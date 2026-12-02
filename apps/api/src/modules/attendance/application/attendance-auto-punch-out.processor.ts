import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PinoLogger } from '../../../common/logging/pino-logger';
import { QueueNames } from '../../../common/queue/queue.names';
import { AttendanceAutoPunchOutService } from './attendance-auto-punch-out.service';

@Processor(QueueNames.attendanceAutoPunchOut)
export class AttendanceAutoPunchOutProcessor extends WorkerHost {
  constructor(
    private readonly engine: AttendanceAutoPunchOutService,
    private readonly logger: PinoLogger,
  ) {
    super();
  }

  async process(_job: Job): Promise<{ tenants: number; closed: number }> {
    const result = await this.engine.tick();
    this.logger.log(
      `Attendance auto punch-out tick tenants=${result.tenants} closed=${result.closed}`,
    );
    return result;
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error) {
    this.logger.error(
      `Attendance auto punch-out job ${job.id} failed after ${job.attemptsMade} attempt(s): ${error.message}`,
    );
  }
}
