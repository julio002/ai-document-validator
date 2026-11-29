import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OcrEngine } from './ocr-engine';
import { TextExtractionError } from './text-extractor';

const fixture = (name: string) => readFileSync(join(__dirname, '../../test/fixtures', name));

// Real Tesseract, offline: the Portuguese model comes from node_modules.
describe('OcrEngine', () => {
  const ocr = new OcrEngine();

  afterAll(async () => {
    await ocr.onModuleDestroy();
  });

  it('reads the text of a synthetic invoice image', async () => {
    const text = await ocr.recognize(fixture('synthetic-invoice.png'));

    expect(text).toContain('NOTA FISCAL');
    expect(text).toContain('11.222.333/0001-81');
    expect(text).toContain('Caneta azul');
    expect(text).toContain('70,00');
  }, 30_000);

  it('throws TextExtractionError for a broken image and keeps working after it', async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const broken = Buffer.concat([pngHeader, Buffer.from('not really an image')]);

    await expect(ocr.recognize(broken)).rejects.toThrow(TextExtractionError);
    await expect(ocr.recognize(fixture('synthetic-invoice.png'))).resolves.toContain('CPF');
  }, 30_000);
});
