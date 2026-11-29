import {
  BadRequestException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  ExtractedText,
  TextExtractionError,
  TextExtractor,
} from '../text-extraction/text-extractor';
import { DocumentsService, UploadedDocument } from './documents.service';

/** Test double: returns a fixed result (or error) and records what it was asked to read. */
class FakeTextExtractor implements TextExtractor {
  calls: Array<{ content: Buffer; fileType: string }> = [];

  constructor(private readonly outcome: ExtractedText | Error) {}

  async extract(content: Buffer, fileType: string): Promise<ExtractedText> {
    this.calls.push({ content, fileType });
    if (this.outcome instanceof Error) {
      throw this.outcome;
    }
    return this.outcome;
  }
}

const PDF_TEXT: ExtractedText = {
  text: 'NOTA FISCAL\nTotal: R$ 70,00',
  method: 'pdf-text-layer',
  pageCount: 1,
};

function fileFrom(content: Buffer, name = 'document.pdf'): UploadedDocument {
  return { originalname: name, size: content.length, buffer: content };
}

describe('DocumentsService.validate', () => {
  const pdf = Buffer.from('%PDF-1.7\nfake but valid header');

  it('accepts a PDF and returns its id, hash and extracted text', async () => {
    const extractor = new FakeTextExtractor(PDF_TEXT);
    const service = new DocumentsService(extractor);

    const result = await service.validate(fileFrom(pdf, 'invoice.pdf'));

    expect(result).toMatchObject({
      fileName: 'invoice.pdf',
      fileType: 'pdf',
      sizeBytes: pdf.length,
      status: 'text_extracted',
      extraction: PDF_TEXT,
    });
    expect(result.documentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.sha256).toBe(createHash('sha256').update(pdf).digest('hex'));
    expect(extractor.calls).toEqual([{ content: pdf, fileType: 'pdf' }]);
  });

  it('rejects a request without a file', async () => {
    const service = new DocumentsService(new FakeTextExtractor(PDF_TEXT));

    await expect(service.validate(undefined)).rejects.toThrow(BadRequestException);
  });

  it('rejects an empty file', async () => {
    const service = new DocumentsService(new FakeTextExtractor(PDF_TEXT));

    await expect(service.validate(fileFrom(Buffer.alloc(0)))).rejects.toThrow(BadRequestException);
  });

  it('rejects unsupported formats without trying to extract text', async () => {
    const extractor = new FakeTextExtractor(PDF_TEXT);
    const service = new DocumentsService(extractor);
    const text = fileFrom(Buffer.from('plain text pretending to be a PDF'), 'fake.pdf');

    await expect(service.validate(text)).rejects.toThrow(UnsupportedMediaTypeException);
    expect(extractor.calls).toHaveLength(0);
  });

  it('turns an unreadable document into 422 with the extractor message', async () => {
    const service = new DocumentsService(
      new FakeTextExtractor(new TextExtractionError('The PDF could not be read.')),
    );

    const error = await service.validate(fileFrom(pdf)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as Error).message).toBe('The PDF could not be read.');
  });

  it('returns 422 when the document has no readable text', async () => {
    const service = new DocumentsService(
      new FakeTextExtractor({ text: '  \n ', method: 'ocr', pageCount: 1 }),
    );

    await expect(service.validate(fileFrom(pdf))).rejects.toThrow(UnprocessableEntityException);
  });

  it('lets unexpected errors through, so they become 500 and get logged', async () => {
    const service = new DocumentsService(new FakeTextExtractor(new Error('worker crashed')));

    await expect(service.validate(fileFrom(pdf))).rejects.toThrow('worker crashed');
  });
});
