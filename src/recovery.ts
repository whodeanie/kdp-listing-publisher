import { z } from 'zod';

export const ListingMetadataSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(200).optional(),
  description: z.string().min(50).max(4000),
  keywords: z.array(z.string()).length(7),
  bisacCategories: z.array(z.string()).min(1).max(2)
});

export type ListingMetadata = z.infer<typeof ListingMetadataSchema>;

export interface FieldError {
  field: keyof ListingMetadata;
  message: string;
  currentValue: string;
}

export interface FieldFixer {
  fix(error: FieldError, original: ListingMetadata): Promise<string | string[]>;
}

export interface SubmitResult {
  ok: boolean;
  failedField?: keyof ListingMetadata;
  errorText?: string;
  asin?: string;
  url?: string;
}

export interface PageDriver {
  fillForm(metadata: ListingMetadata): Promise<void>;
  trySubmit(): Promise<SubmitResult>;
  updateField(field: keyof ListingMetadata, value: string | string[]): Promise<void>;
  screenshotOnError(label: string): Promise<void>;
}

export class RecoveryLoop {
  constructor(
    private driver: PageDriver,
    private fixer: FieldFixer,
    private maxAttempts: number = 3
  ) {}

  async publish(metadata: ListingMetadata): Promise<SubmitResult> {
    ListingMetadataSchema.parse(metadata);
    let working: ListingMetadata = structuredClone(metadata);
    await this.driver.fillForm(working);

    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      const result = await this.driver.trySubmit();
      if (result.ok) return result;

      if (!result.failedField || !result.errorText) {
        await this.driver.screenshotOnError(`unknown-error-attempt-${attempt}`);
        throw new Error(`Submit failed without specific field info: ${JSON.stringify(result)}`);
      }

      const fix = await this.fixer.fix(
        {
          field: result.failedField,
          message: result.errorText,
          currentValue: stringify(working[result.failedField])
        },
        working
      );

      working = { ...working, [result.failedField]: fix } as ListingMetadata;
      await this.driver.updateField(result.failedField, fix);
    }

    await this.driver.screenshotOnError('exceeded-attempts');
    throw new Error(`Exceeded ${this.maxAttempts} recovery attempts`);
  }
}

function stringify(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.join(', ');
  return JSON.stringify(v);
}
