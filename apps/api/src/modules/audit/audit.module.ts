import { Module } from '@nestjs/common';
import { AuditWriter } from './application/audit.writer';
import { TracksService } from './application/tracks.service';
import { ActivityController } from './interface/http/activity.controller';
import { TracksController } from './interface/http/tracks.controller';

@Module({
  controllers: [TracksController, ActivityController],
  providers: [AuditWriter, TracksService],
  exports: [AuditWriter, TracksService],
})
export class AuditModule {}
