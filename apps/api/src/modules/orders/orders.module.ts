import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { OrdersService } from './application/orders.service';
import { OrdersController } from './interface/http/orders.controller';

@Module({
  imports: [AuditModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
