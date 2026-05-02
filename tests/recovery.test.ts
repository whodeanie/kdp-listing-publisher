import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { RecoveryLoop, ListingMetadataSchema } from '../src/recovery.js';
import type { PageDriver, FieldFixer, SubmitResult, ListingMetadata, FieldError } from '../src/recovery.js';

const validMetadata: ListingMetadata = {
  title: 'Tropical Flowers Coloring Book',
  description: 'A 30 page printable coloring book of tropical flowers. KDP compliant trim, single sided pages, no bleed through.',
  keywords: ['tropical', 'flowers', 'coloring book', 'adult', 'printable', 'gift', 'stress relief'],
  bisacCategories: ['CRA006000']
};

class StubDriver implements PageDriver {
  public attempts = 0;
  public updated: { field: string; value: unknown }[] = [];
  constructor(private failingFieldOnce?: keyof ListingMetadata) {}
  async fillForm(): Promise<void> {}
  async trySubmit(): Promise<SubmitResult> {
    this.attempts += 1;
    if (this.failingFieldOnce && this.attempts === 1) {
      return { ok: false, failedField: this.failingFieldOnce, errorText: 'forbidden token in field' };
    }
    return { ok: true, asin: 'B0TESTASIN' };
  }
  async updateField(field: keyof ListingMetadata, value: string | string[]): Promise<void> {
    this.updated.push({ field, value });
  }
  async screenshotOnError(): Promise<void> {}
}

class StubFixer implements FieldFixer {
  async fix(error: FieldError): Promise<string | string[]> {
    if (error.field === 'keywords') return ['safe', 'words', 'only', 'here', 'plus', 'more', 'tags'];
    return 'sanitized';
  }
}

test('schema accepts valid metadata', () => {
  assert.doesNotThrow(() => ListingMetadataSchema.parse(validMetadata));
});

test('schema rejects too few keywords', () => {
  assert.throws(() => ListingMetadataSchema.parse({ ...validMetadata, keywords: ['a', 'b'] }));
});

test('recovery succeeds on first try when no error', async () => {
  const driver = new StubDriver();
  const loop = new RecoveryLoop(driver, new StubFixer(), 3);
  const result = await loop.publish(validMetadata);
  assert.equal(result.ok, true);
  assert.equal(driver.attempts, 1);
  assert.equal(driver.updated.length, 0);
});

test('recovery fixes single field error and republishes', async () => {
  const driver = new StubDriver('keywords');
  const loop = new RecoveryLoop(driver, new StubFixer(), 3);
  const result = await loop.publish(validMetadata);
  assert.equal(result.ok, true);
  assert.equal(driver.attempts, 2);
  assert.equal(driver.updated.length, 1);
  assert.equal(driver.updated[0].field, 'keywords');
});

test('recovery throws after exceeding max attempts', async () => {
  class AlwaysFail implements PageDriver {
    async fillForm(): Promise<void> {}
    async trySubmit(): Promise<SubmitResult> {
      return { ok: false, failedField: 'description', errorText: 'too short' };
    }
    async updateField(): Promise<void> {}
    async screenshotOnError(): Promise<void> {}
  }
  const loop = new RecoveryLoop(new AlwaysFail(), new StubFixer(), 2);
  await assert.rejects(() => loop.publish(validMetadata), /Exceeded 2 recovery attempts/);
});
