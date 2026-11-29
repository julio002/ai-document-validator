import {
  BadRequestException,
  Injectable,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  ExtractedText,
  TextExtractionError,
  TextExtractor,
} from '../text-extraction/text-extractor';
import { FILE_FIELD_NAME } from './documents.constants';
import { detectFileType, SupportedFileType } from './file-type';

/** Minimal view of an uploaded file, so the service does not depend on Multer. */
export interface UploadedDocument {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export interface DocumentResult {
  documentId: string;
  fileName: string;
  fileType: SupportedFileType;
  sizeBytes: number;
  sha256: string;
  /** Last pipeline step the document went through. */
  status: 'text_extracted';
  extraction: ExtractedText;
}

@Injectable()
export class DocumentsService {
  constructor(private readonly textExtractor: TextExtractor) {}

  /**
   * Runs the pipeline steps built so far: intake (is this a supported file?) and text
   * extraction. LLM extraction and validation come next (see ROADMAP.md).
   */
  async validate(file: UploadedDocument | undefined): Promise<DocumentResult> {
    if (!file) {
      throw new BadRequestException(
        `Send the document in the "${FILE_FIELD_NAME}" field (multipart/form-data).`,
      );
    }

    const fileType = this.checkFile(file);
    const extraction = await this.extractText(file.buffer, fileType);

    return {
      documentId: randomUUID(),
      fileName: file.originalname,
      fileType,
      sizeBytes: file.size,
      sha256: createHash('sha256').update(file.buffer).digest('hex'),
      status: 'text_extracted',
      extraction,
    };
  }

  private checkFile(file: UploadedDocument): SupportedFileType {
    if (file.size === 0 || file.buffer.length === 0) {
      throw new BadRequestException('The file is empty.');
    }

    const fileType = detectFileType(file.buffer);
    if (!fileType) {
      throw new UnsupportedMediaTypeException('Only PDF, PNG and JPEG files are supported.');
    }

    return fileType;
  }

  private async extractText(content: Buffer, fileType: SupportedFileType): Promise<ExtractedText> {
    let extraction: ExtractedText;
    try {
      extraction = await this.textExtractor.extract(content, fileType);
    } catch (error) {
      // A file we cannot read is a problem with the input (422), not a server error (500).
      if (error instanceof TextExtractionError) {
        throw new UnprocessableEntityException(error.message);
      }
      throw error;
    }

    if (extraction.text.trim() === '') {
      throw new UnprocessableEntityException('No readable text was found in the document.');
    }

    return extraction;
  }
}
