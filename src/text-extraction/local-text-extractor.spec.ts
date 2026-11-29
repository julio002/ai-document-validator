import { LocalTextExtractor, MAX_OCR_PAGES } from './local-text-extractor';
import { OcrEngine } from './ocr-engine';
import { PdfReader } from './pdf-reader';
import { TextExtractionError } from './text-extractor';

// These tests check the routing logic only, so the PDF reader and the OCR engine are
// replaced by fakes. The real ones are tested in pdf-reader.spec.ts and ocr-engine.spec.ts.

class FakePdfReader extends PdfReader {
  renderCalls = 0;

  constructor(private readonly pageTexts: string[]) {
    super();
  }

  override async readPageTexts(): Promise<string[]> {
    return this.pageTexts;
  }

  override async renderPages(): Promise<Buffer[]> {
    this.renderCalls++;
    return this.pageTexts.map((_, index) => Buffer.from(`image of page ${index + 1}`));
  }
}

class FakeOcrEngine extends OcrEngine {
  readonly images: string[] = [];

  override async recognize(image: Buffer): Promise<string> {
    this.images.push(image.toString());
    return `  text read from ${image.toString()}\n`;
  }
}

describe('LocalTextExtractor', () => {
  it('runs OCR on images', async () => {
    const ocr = new FakeOcrEngine();
    const extractor = new LocalTextExtractor(new FakePdfReader([]), ocr);

    const result = await extractor.extract(Buffer.from('photo'), 'jpeg');

    expect(result).toEqual({ text: 'text read from photo', method: 'ocr', pageCount: 1 });
  });

  it('reads the text layer of a PDF and does not run OCR', async () => {
    const pdf = new FakePdfReader(['Page one\n', '', '  Page three']);
    const ocr = new FakeOcrEngine();
    const extractor = new LocalTextExtractor(pdf, ocr);

    const result = await extractor.extract(Buffer.from('%PDF-'), 'pdf');

    expect(result).toEqual({
      text: 'Page one\n\nPage three',
      method: 'pdf-text-layer',
      pageCount: 3,
    });
    expect(pdf.renderCalls).toBe(0);
    expect(ocr.images).toHaveLength(0);
  });

  it('falls back to OCR, page by page, when the PDF has no text layer', async () => {
    const ocr = new FakeOcrEngine();
    const extractor = new LocalTextExtractor(new FakePdfReader(['', ' \n']), ocr);

    const result = await extractor.extract(Buffer.from('%PDF-'), 'pdf');

    expect(ocr.images).toEqual(['image of page 1', 'image of page 2']);
    expect(result).toEqual({
      text: 'text read from image of page 1\n\ntext read from image of page 2',
      method: 'ocr',
      pageCount: 2,
    });
  });

  it('refuses to OCR scanned PDFs over the page limit', async () => {
    const pdf = new FakePdfReader(Array<string>(MAX_OCR_PAGES + 1).fill(''));
    const extractor = new LocalTextExtractor(pdf, new FakeOcrEngine());

    await expect(extractor.extract(Buffer.from('%PDF-'), 'pdf')).rejects.toThrow(
      TextExtractionError,
    );
    expect(pdf.renderCalls).toBe(0);
  });
});
