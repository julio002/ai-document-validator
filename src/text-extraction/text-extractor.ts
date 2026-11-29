import { SupportedFileType } from '../documents/file-type';

/** How the text was obtained. */
export type ExtractionMethod = 'pdf-text-layer' | 'ocr';

export interface ExtractedText {
  /** Plain text of the whole document. Pages are separated by a blank line. */
  text: string;
  method: ExtractionMethod;
  pageCount: number;
}

/**
 * The document could not be read: a corrupted or password-protected PDF, an image that
 * cannot be decoded, or a scan that is too long to OCR. The message is safe to show to
 * the API client.
 */
export class TextExtractionError extends Error {
  override readonly name = 'TextExtractionError';
}

/**
 * Turns a document into plain text. The rest of the pipeline only depends on this
 * contract, so the implementation (local libraries today, maybe a cloud OCR service
 * later) can change without touching it.
 *
 * It is an abstract class instead of a TypeScript interface because NestJS needs a
 * value at runtime to use as the injection token, and interfaces disappear when the
 * code is compiled to JavaScript.
 */
export abstract class TextExtractor {
  abstract extract(content: Buffer, fileType: SupportedFileType): Promise<ExtractedText>;
}
