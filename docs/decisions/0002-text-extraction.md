# 0002 — Text extraction: text layer first, local OCR as fallback

## Context

The next step of the pipeline (LLM extraction) needs the document as plain text. Documents
arrive in three shapes:

- PDFs made by software (an ERP, a bank, a city hall website). They have a **text layer**:
  the text is stored in the file and can be read exactly.
- Scanned PDFs. Each page is only an image, so there is no text layer.
- Photos and scans sent as PNG or JPEG.

The roadmap asks for one `TextExtractor` interface, so the way we read text can change later
without touching the rest of the code.

## Decision

**One contract.** `TextExtractor` has one method:
`extract(content, fileType) → { text, method, pageCount }`. `DocumentsService` depends only
on it. It is an abstract class, not a TypeScript interface, because NestJS needs a value at
runtime to use as the injection token, and interfaces are removed when TypeScript compiles to
JavaScript. Tests replace it with a fake.

**Text layer first, OCR as a fallback.** The implementation (`LocalTextExtractor`) does:

| Input | What we do | Typical time |
| --- | --- | --- |
| PDF with a text layer | Read the text layer | under 100 ms |
| PDF without any text | Render each page as an image (2x zoom, 144 DPI) and run OCR | 0.5 to 1 s per page |
| PNG or JPEG | Run OCR | 0.5 to 1 s |

The text layer is exact and fast, so we only pay for OCR when there is no other way.

**Libraries, all running locally:**

- **pdf-parse v2** to read PDFs. It wraps Mozilla's pdf.js (the PDF engine of Firefox), ships a
  CommonJS build that works with our Jest setup, keeps the reading order and table rows, and
  can also render pages as images for the OCR fallback. We also tried `pdf2json`: it has no
  dependencies, but it returned the lines from the bottom of the page to the top and wrote
  the CNPJ as `1 1.222.333/0001-81`, with a space that would break the check-digit
  validation of step 5.
- **tesseract.js v7** for OCR. It is Tesseract compiled to WebAssembly, so there is nothing to
  install on the machine. The Portuguese model comes from the npm package
  `@tesseract.js-data/por`, so OCR works offline (in CI and in containers without internet).
  We use automatic page segmentation (`PSM.AUTO`): the default mode skipped the table rows of
  our sample invoice.

We did not use a cloud OCR service (AWS Textract, Google Document AI, Azure Document
Intelligence). They do better on bad scans and handwriting, but they cost money per page,
need API keys, and send the documents to a third party. Tests and CI must run without any of
that. If we need one later, it becomes another `TextExtractor` implementation.

**Errors are the client's input problem, not a server error.** A PDF that cannot be parsed
(corrupted or password-protected), an image that cannot be decoded, or a document with no
text at all returns `422 Unprocessable Entity` with a message that says why. The extractors
throw `TextExtractionError`; `DocumentsService` turns it into the HTTP error, so the
extractors know nothing about HTTP.

**Limits.** A scanned PDF with more than 5 pages is rejected with 422, because OCR takes
up to a second per page and runs inside the request. Async processing (roadmap step 8)
can raise this limit.

**One OCR worker, reused.** Starting Tesseract takes time and memory, so `OcrEngine` starts
one worker on the first OCR request, keeps it, and stops it when the app shuts down.

## Consequences

- `node_modules` grows by about 150 MB: pdf.js, a native canvas library that pdf-parse uses
  to render pages, and Tesseract with its model. Acceptable for a service that does OCR.
- Tests run Node with `--experimental-vm-modules` (see the `test` script). pdf.js loads its
  worker code with a dynamic `import()`, and Jest only supports that with this flag. The app
  itself runs without it.
- Node.js 22.3 or newer is required (pdf-parse needs it; Node 20 is out of support).
- OCR works well on clean, straight scans. Skewed phone photos, low resolution and handwriting
  will give worse text. Step 7 (evaluation) will measure this with a dataset.
- A PDF that has a small text layer on top of scanned pages (for example only a header) is
  read from the text layer only. OCR per page, for pages without text, can be added if real
  documents need it.
- One worker reads one image at a time, so OCR requests that arrive together wait in line.
  A pool of workers or the queue of step 8 can fix this when there is real traffic.
