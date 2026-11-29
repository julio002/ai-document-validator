import { Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FILE_FIELD_NAME, MAX_FILE_SIZE_BYTES } from './documents.constants';
import { DocumentResult, DocumentsService } from './documents.service';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /**
   * Receives a document for validation and returns what the pipeline produced so far.
   *
   * Returns 202 Accepted: the document went through the first steps (intake and text
   * extraction), and the next steps (LLM extraction and validation) will build on this
   * response.
   */
  @Post('validate')
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor(FILE_FIELD_NAME, { limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 } }),
  )
  validate(@UploadedFile() file: Express.Multer.File | undefined): Promise<DocumentResult> {
    return this.documents.validate(file);
  }
}
