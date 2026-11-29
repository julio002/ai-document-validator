import { Injectable } from '@nestjs/common';
import { PDFParse } from 'pdf-parse';
import { TextExtractionError } from './text-extractor';

/**
 * Zoom used to turn a PDF page into an image before OCR. PDF pages are measured at
 * 72 points per inch, so 2x gives 144 DPI: sharp enough for printed documents while
 * keeping OCR under a second per page.
 */
const RENDER_SCALE = 2;

const UNREADABLE_PDF_MESSAGE =
  'The PDF could not be read. It may be corrupted or password-protected.';

/** Thin wrapper around pdf-parse (which uses Mozilla's pdf.js) with the two things we need. */
@Injectable()
export class PdfReader {
  /** Returns the text layer of each page. A scanned page has no text layer, so its text is empty. */
  async readPageTexts(content: Buffer): Promise<string[]> {
    return this.withPdf(content, async (pdf) => {
      const result = await pdf.getText();
      return result.pages.map((page) => page.text);
    });
  }

  /** Renders every page as a PNG image, so it can be sent to OCR. */
  async renderPages(content: Buffer): Promise<Buffer[]> {
    return this.withPdf(content, async (pdf) => {
      const result = await pdf.getScreenshot({
        scale: RENDER_SCALE,
        imageBuffer: true,
        imageDataUrl: false,
      });
      return result.pages.map((page) => Buffer.from(page.data));
    });
  }

  /** Opens the PDF, runs `read` and always frees the parser, turning parse errors into ours. */
  private async withPdf<T>(content: Buffer, read: (pdf: PDFParse) => Promise<T>): Promise<T> {
    const pdf = new PDFParse({ data: content });
    try {
      return await read(pdf);
    } catch (error) {
      throw new TextExtractionError(UNREADABLE_PDF_MESSAGE, { cause: error });
    } finally {
      await pdf.destroy();
    }
  }
}
