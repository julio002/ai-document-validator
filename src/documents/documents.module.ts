import { Module } from '@nestjs/common';
import { TextExtractionModule } from '../text-extraction/text-extraction.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [TextExtractionModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}
