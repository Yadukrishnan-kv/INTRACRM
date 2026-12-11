import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CommsGateway } from './application/comms.gateway';
import { CommsService } from './application/comms.service';
import { CommsController } from './interface/http/comms.controller';

@Module({
  imports: [AuditModule],
  controllers: [CommsController],
  providers: [CommsGateway, CommsService],
  exports: [CommsService],
})
export class CommsModule {}
