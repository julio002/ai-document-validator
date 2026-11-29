# ai-document-validator

[![CI](https://github.com/julio002/ai-document-validator/actions/workflows/ci.yml/badge.svg)](https://github.com/julio002/ai-document-validator/actions/workflows/ci.yml)

API that extracts and validates data from PDFs and images with LLMs. Built with NestJS and TypeScript.

Companies receive documents (invoices, proofs of address, IDs) as scans, photos and PDFs, and
someone has to read each one, type the data into a system and check if it makes sense. This
project automates that: it reads the document, extracts the fields into JSON, validates them
with deterministic rules and flags what a human should review.

> Status: work in progress, built step by step. See [ROADMAP.md](ROADMAP.md).

## How it works

```mermaid
flowchart LR
    A[Client uploads file] --> B[Intake<br/>type and size check]
    B --> C[Text extraction<br/>PDF text / OCR]
    C --> D[LLM extraction<br/>fills a typed schema]
    D --> E[Validation rules<br/>formats, check digits, totals]
    E --> F{Confidence<br/>high enough?}
    F -- yes --> G[Validated JSON]
    F -- no --> H[Flagged for<br/>human review]
```

The LLM only fills the fields. Every value is then checked by plain code (for example the
check digits of a Brazilian CPF), because a model can return a well-formatted value that is
still wrong.

Done so far: **intake** and **text extraction**. The other steps are on the roadmap.

Text extraction runs locally, with no external service or API key:

- PDF made by software: its text layer is read directly (exact and fast).
- Scanned PDF (no text layer): each page is rendered as an image and read with OCR.
- PNG or JPEG: read with OCR (Tesseract, Portuguese model, offline).

## API

### `POST /documents/validate`

Send the document as `multipart/form-data` in the `file` field. Accepted: PDF, PNG and JPEG
up to 10 MB. The type is detected from the file content, not from its name.

```bash
curl -F "file=@test/fixtures/synthetic-invoice.pdf" http://localhost:3000/documents/validate
```

```json
{
  "documentId": "0bf52598-8456-4ed2-8d1f-14b09a21f101",
  "fileName": "synthetic-invoice.pdf",
  "fileType": "pdf",
  "sizeBytes": 22951,
  "sha256": "a90fd9e6ea040cc15d45da95a28231b8830d97968b18bdc2f8b887731380bf2e",
  "status": "text_extracted",
  "extraction": {
    "text": "NOTA FISCAL DE SERVIÇO\nDocumento sintético de exemplo. Dados fictícios.\n...\nTotal: R$ 70,00",
    "method": "pdf-text-layer",
    "pageCount": 1
  }
}
```

- `extraction.method`: `pdf-text-layer` (text read from the PDF) or `ocr` (text read from images).
- `extraction.text`: plain text of the document. Pages are separated by a blank line.

| Status | When |
| --- | --- |
| `202` | Document accepted and its text extracted |
| `400` | No file in the `file` field, or empty file |
| `413` | File larger than 10 MB |
| `415` | Not a PDF, PNG or JPEG (even if the name ends in `.pdf`) |
| `422` | The file cannot be read (corrupted or password-protected PDF, broken image), no text was found, or it is a scanned PDF with more than 5 pages |

Try it with the synthetic samples in [test/fixtures](test/fixtures): `synthetic-invoice.png` and
`synthetic-scanned-invoice.pdf` go through OCR.

### `GET /health`

Returns `{ "status": "ok", "uptimeSeconds": 42 }`.

## Running locally

Requires Node.js 22.3 or newer.

```bash
npm install
npm run start:dev      # http://localhost:3000
npm test               # unit tests
npm run test:e2e       # API tests (real PDF reader and OCR, offline)
```

With Docker:

```bash
docker build -t ai-document-validator .
docker run -p 3000:3000 ai-document-validator
```

## Design decisions

Each important decision is written down in [docs/decisions](docs/decisions):

- [0001 — File intake: check the file signature, not the extension](docs/decisions/0001-file-intake.md)
- [0002 — Text extraction: text layer first, local OCR as fallback](docs/decisions/0002-text-extraction.md)

## Data

Only synthetic sample documents are used in this repository. No real personal data.

## License

MIT
