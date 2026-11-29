import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectFileType } from '../documents/file-type';
import { PdfReader } from './pdf-reader';
import { TextExtractionError } from './text-extractor';

const fixture = (name: string) => readFileSync(join(__dirname, '../../test/fixtures', name));

describe('PdfReader', () => {
  const reader = new PdfReader();

  it('reads the text layer of a PDF made by software', async () => {
    const pages = await reader.readPageTexts(fixture('synthetic-invoice.pdf'));

    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain('NOTA FISCAL DE SERVIÇO');
    expect(pages[0]).toContain('CNPJ: 11.222.333/0001-81');
    expect(pages[0]).toContain('Total: R$ 70,00');
  });

  it('returns empty text for a scanned PDF, which has no text layer', async () => {
    const pages = await reader.readPageTexts(fixture('synthetic-scanned-invoice.pdf'));

    expect(pages).toHaveLength(1);
    expect(pages[0].trim()).toBe('');
  });

  it('renders each page as a PNG image', async () => {
    const images = await reader.renderPages(fixture('synthetic-scanned-invoice.pdf'));

    expect(images).toHaveLength(1);
    expect(detectFileType(images[0])).toBe('png');
  });

  it('throws TextExtractionError for a broken PDF with a valid header', async () => {
    const broken = Buffer.from('%PDF-1.7\nthis is not really a PDF');

    await expect(reader.readPageTexts(broken)).rejects.toThrow(TextExtractionError);
  });
});
