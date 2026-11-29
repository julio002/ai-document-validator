import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MAX_FILE_SIZE_BYTES } from '../src/documents/documents.constants';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name));

// The whole app with the real PDF reader and the real OCR (offline, no API keys).
describe('API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    // Also stops the OCR worker, so Jest can exit.
    await app.close();
  });

  it('GET /health is up', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.body.status).toBe('ok');
  });

  describe('POST /documents/validate', () => {
    it('reads the text layer of a PDF', async () => {
      const response = await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', fixture('synthetic-invoice.pdf'), {
          filename: 'invoice.pdf',
          contentType: 'application/pdf',
        })
        .expect(202);

      expect(response.body).toMatchObject({
        fileType: 'pdf',
        fileName: 'invoice.pdf',
        status: 'text_extracted',
        extraction: { method: 'pdf-text-layer', pageCount: 1 },
      });
      expect(response.body.extraction.text).toContain('CNPJ: 11.222.333/0001-81');
    });

    it('runs OCR on an image', async () => {
      const response = await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', fixture('synthetic-invoice.png'), {
          filename: 'invoice.png',
          contentType: 'image/png',
        })
        .expect(202);

      expect(response.body).toMatchObject({
        fileType: 'png',
        extraction: { method: 'ocr', pageCount: 1 },
      });
      expect(response.body.extraction.text).toContain('NOTA FISCAL');
    }, 30_000);

    it('runs OCR on a scanned PDF', async () => {
      const response = await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', fixture('synthetic-scanned-invoice.pdf'), {
          filename: 'scan.pdf',
          contentType: 'application/pdf',
        })
        .expect(202);

      expect(response.body.extraction).toMatchObject({ method: 'ocr', pageCount: 1 });
      expect(response.body.extraction.text).toContain('NOTA FISCAL');
    }, 30_000);

    it('rejects a broken PDF with 422', async () => {
      const response = await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', Buffer.from('%PDF-1.7\nnot really a PDF'), {
          filename: 'broken.pdf',
          contentType: 'application/pdf',
        })
        .expect(422);

      expect(response.body.message).toMatch(/could not be read/);
    });

    it('rejects a request without a file with 400', async () => {
      await request(app.getHttpServer()).post('/documents/validate').expect(400);
    });

    it('rejects an unsupported format with 415, even with a .pdf name', async () => {
      await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', Buffer.from('not a pdf'), {
          filename: 'fake.pdf',
          contentType: 'application/pdf',
        })
        .expect(415);
    });

    it('rejects files over the size limit with 413', async () => {
      const tooBig = Buffer.alloc(MAX_FILE_SIZE_BYTES + 1, 0x20);
      tooBig.write('%PDF-1.7', 0);

      await request(app.getHttpServer())
        .post('/documents/validate')
        .attach('file', tooBig, { filename: 'big.pdf', contentType: 'application/pdf' })
        .expect(413);
    });
  });
});
