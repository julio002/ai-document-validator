import { Module } from '@nestjs/common';
import { LocalTextExtractor } from './local-text-extractor';
import { OcrEngine } from './ocr-engine';
import { PdfReader } from './pdf-reader';
import { TextExtractor } from './text-extractor';

@Module({
  providers: [PdfReader, OcrEngine, { provide: TextExtractor, useClass: LocalTextExtractor }],
  // Other modules only see the contract, not the implementation.
  exports: [TextExtractor],
})
export class TextExtractionModule {}
