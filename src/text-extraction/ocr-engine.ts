import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { dirname, join } from 'node:path';
import { createWorker, OEM, PSM, Worker } from 'tesseract.js';
import { TextExtractionError } from './text-extractor';

/**
 * Portuguese model for Tesseract, installed from npm (`@tesseract.js-data/por`) so OCR
 * works offline. Without `langPath`, tesseract.js downloads the model from a CDN the
 * first time it runs. `4.0.0_best_int` is the same model that download would use.
 */
const PORTUGUESE_MODEL_DIR = join(
  dirname(require.resolve('@tesseract.js-data/por/package.json')),
  '4.0.0_best_int',
);

/**
 * Reads text from images with Tesseract (tesseract.js, compiled to WebAssembly, so there
 * is no system dependency to install).
 *
 * Starting a Tesseract worker takes time and memory, so we start one on the first OCR
 * request and reuse it. The worker runs one job at a time; concurrent requests wait in
 * its queue.
 */
@Injectable()
export class OcrEngine implements OnModuleDestroy {
  private worker: Promise<Worker> | null = null;

  async recognize(image: Buffer): Promise<string> {
    const worker = await this.getWorker();
    try {
      const { data } = await worker.recognize(image);
      return data.text;
    } catch (error) {
      throw new TextExtractionError('The image could not be read.', { cause: error });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      const worker = await this.worker;
      this.worker = null;
      await worker.terminate();
    }
  }

  private getWorker(): Promise<Worker> {
    this.worker ??= this.startWorker().catch((error: unknown) => {
      // Do not keep a failed start in cache: the next request should try again.
      this.worker = null;
      throw error;
    });
    return this.worker;
  }

  private async startWorker(): Promise<Worker> {
    const worker = await createWorker('por', OEM.LSTM_ONLY, {
      langPath: PORTUGUESE_MODEL_DIR,
      // The model is already on disk; do not write a cached copy to the working directory.
      cacheMethod: 'none',
      // Failed jobs already reject their promise. Without a handler, tesseract.js also
      // throws the error outside of it, which would crash the process on a bad image.
      errorHandler: () => undefined,
    });
    await worker.setParameters({
      // Automatic page segmentation finds blocks, columns and table rows. The tesseract.js
      // default reads the image as one single block, and it skipped the table rows of our
      // sample invoice.
      tessedit_pageseg_mode: PSM.AUTO,
      // Tesseract prints notes such as "Estimating resolution as 322" for every image.
      // They are not errors, so keep them out of the logs.
      debug_file: '/dev/null',
    });
    return worker;
  }
}
