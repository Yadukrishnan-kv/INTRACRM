import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { TargetsService } from './application/targets.service';
import { TargetsController } from './interface/http/targets.controller';

@Module({
  imports: [AuditModule],
  controllers: [TargetsController],
  providers: [TargetsService],
  exports: [TargetsService],
})
export class TargetsModule {}
