# Test fixtures

Synthetic documents only. The company, the person and the numbers are made up. The CNPJ and
CPF are example numbers often used in documentation; they have valid check digits so the
validation step can use them later.

| File | What it is |
| --- | --- |
| `synthetic-invoice.html` | Source of the sample invoice |
| `synthetic-invoice.pdf` | The invoice printed to PDF: has a text layer |
| `synthetic-invoice.png` | A screenshot of the invoice (grayscale): needs OCR |
| `synthetic-scanned-invoice.pdf` | A PDF that only contains the PNG above, like a scanner would make: no text layer, needs OCR |

They were made from the HTML with headless Chromium (Playwright): `page.pdf()` for the PDF,
`page.screenshot()` at 2x for the PNG, and a page with only that image printed to PDF for the
scanned version.
