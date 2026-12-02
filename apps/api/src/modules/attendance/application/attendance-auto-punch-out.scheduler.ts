import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QueueNames } from '../../../common/queue/queue.names';

@Injectable()
export class AttendanceAutoPunchOutScheduler implements OnModuleInit {
  constructor(@InjectQueue(QueueNames.attendanceAutoPunchOut) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'attendance-auto-punch-out',
      { every: 5 * 60 * 1000 },
      { name: 'tick', data: {} },
    );
  }
}
