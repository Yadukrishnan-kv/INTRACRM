import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JobsModule } from '../../jobs/jobs.module';
import { QueueNames } from '../../common/queue/queue.names';
import { AuditModule } from '../audit/audit.module';
import { AttendanceAutoPunchOutProcessor } from './application/attendance-auto-punch-out.processor';
import { AttendanceAutoPunchOutScheduler } from './application/attendance-auto-punch-out.scheduler';
import { AttendanceAutoPunchOutService } from './application/attendance-auto-punch-out.service';
import { AttendanceService } from './application/attendance.service';
import { AttendanceController } from './interface/http/attendance.controller';

@Module({
  imports: [
    JobsModule,
    BullModule.registerQueue({ name: QueueNames.attendanceAutoPunchOut }),
    AuditModule,
  ],
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    AttendanceAutoPunchOutService,
    AttendanceAutoPunchOutProcessor,
    AttendanceAutoPunchOutScheduler,
  ],
  exports: [AttendanceService],
})
export class AttendanceModule {}
