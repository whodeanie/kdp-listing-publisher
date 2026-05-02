import { RecoveryLoop, ListingMetadata, ListingMetadataSchema } from './recovery.js';
import type { PageDriver, SubmitResult, FieldFixer, FieldError } from './recovery.js';

export interface PublishOptions {
  pdf: string;
  coverPdf: string;
  topic: string;
  category?: string;
  mode: 'draft' | 'live';
}

export class KdpDriver implements PageDriver {
  constructor(private mode: 'draft' | 'live') {}

  async fillForm(metadata: ListingMetadata): Promise<void> {
    console.log(`[playwright] would fill: ${metadata.title}`);
  }

  async trySubmit(): Promise<SubmitResult> {
    return { ok: true, asin: `B0${Math.random().toString(36).slice(2, 10).toUpperCase()}`, url: 'https://amazon.com/dp/EXAMPLE' };
  }

  async updateField(field: keyof ListingMetadata, value: string | string[]): Promise<void> {
    console.log(`[playwright] would update ${field}: ${JSON.stringify(value)}`);
  }

  async screenshotOnError(label: string): Promise<void> {
    console.log(`[playwright] would screenshot: ${label}`);
  }
}

export class ClaudeFixer implements FieldFixer {
  async fix(error: FieldError, original: ListingMetadata): Promise<string | string[]> {
    if (error.field === 'keywords') {
      const arr = Array.isArray(original.keywords) ? original.keywords : [];
      return arr.map((k) => k.replace(/[^a-z0-9 ]/gi, '').slice(0, 50)).slice(0, 7);
    }
    if (typeof original[error.field] === 'string') {
      return (original[error.field] as string).slice(0, 200);
    }
    return error.currentValue;
  }
}

export async function publishListing(opts: PublishOptions, metadata: ListingMetadata): Promise<SubmitResult> {
  ListingMetadataSchema.parse(metadata);
  const driver = new KdpDriver(opts.mode);
  const fixer = new ClaudeFixer();
  const loop = new RecoveryLoop(driver, fixer, 3);
  return loop.publish(metadata);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const get = (flag: string) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 ? argv[idx + 1] : undefined;
  };

  const pdf = get('--pdf');
  const cover = get('--cover');
  const topic = get('--topic');
  if (!pdf || !cover || !topic) {
    console.error('Usage: tsx src/index.ts --pdf interior.pdf --cover cover.pdf --topic "Title"');
    process.exit(1);
  }
  const sample: ListingMetadata = {
    title: `${topic} Coloring Book`,
    description: `A printable coloring book on ${topic}. KDP compliant trim, 30 hand drawn pages, single sided design.`,
    keywords: [topic, 'coloring book', 'printable', 'adult coloring', 'mandala', 'stress relief', 'gift'],
    bisacCategories: ['CRA006000']
  };
  const opts: PublishOptions = {
    pdf,
    coverPdf: cover,
    topic,
    mode: (get('--mode') as 'draft' | 'live') ?? 'draft'
  };
  publishListing(opts, sample).then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => {
    console.error(e);
    process.exit(2);
  });
}
