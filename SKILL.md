---
name: kdp-listing-publisher
description: End to end KDP listing automation. Claude generates listing metadata, Playwright drives the KDP form, an LLM recovery loop catches validation errors and routes them back to Claude for targeted field rewrites. Use when the user has a print ready PDF and needs it published on KDP without manual UI work.
allowed_tools: [Read, Write, Bash]
---

# KDP Listing Publisher

Drive a KDP listing from PDF to published in roughly 90 seconds. No public KDP API, so this skill uses Playwright to control the form and Claude for metadata and error recovery.

## When to use

- The user has a print ready PDF (cover plus interior) and wants it on KDP.
- The user wants to bulk publish a series with consistent metadata.
- The user is hitting KDP validation errors and wants automated recovery.

## Inputs

- `pdf`: path to the interior PDF.
- `cover_pdf`: path to the cover PDF.
- `topic`: short string used for metadata generation.
- `category`: BISAC category override, optional.
- `mode`: `draft` (save without publish) or `live` (publish on success).

## Stages

1. Validate inputs (file exists, page count meets KDP minimum).
2. Claude generates: title, subtitle, description, 7 keywords, 2 BISAC categories.
3. Playwright opens KDP, signs in via stored session, fills the form.
4. Submit. On validation error, capture the failing field and error text.
5. Claude rewrites just the failing field with the error context. Retry up to 3 times.
6. On success, save listing metadata to `output/listings.jsonl`.

## Outputs

- A draft or published listing on KDP.
- `output/listings.jsonl` row with status, ASIN, listing URL.

## Conversational entry

When the user says any of:
- "Publish this PDF to KDP"
- "Bulk upload my puzzle books"
- "List this book on Amazon KDP"

Run `npm run publish -- --pdf path/to/book.pdf --cover path/to/cover.pdf --topic "Tropical Flowers"`.

## Safety

This skill controls a real account and creates real listings. Default mode is `draft` to require human approval before going live.
