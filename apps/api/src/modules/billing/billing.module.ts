import { Module } from '@nestjs/common';
import { ActivitiesModule } from '../activities/activities.module';
import { AuditModule } from '../audit/audit.module';
import { BillingGateway } from './application/billing.gateway';
import { BillingService } from './application/billing.service';
import { CustomerSyncService } from './application/customer-sync.service';
import { InvoiceSyncService } from './application/invoice-sync.service';
import { PaymentReceiptPdfService } from './application/payment-receipt-pdf.service';
import { PaymentStatusService } from './application/payment-status.service';
import { BillingController } from './interface/http/billing.controller';
import { BillingWebhookController } from './interface/http/billing-webhook.controller';

@Module({
  imports: [ActivitiesModule, AuditModule],
  controllers: [BillingController, BillingWebhookController],
  providers: [
    BillingGateway,
    CustomerSyncService,
    InvoiceSyncService,
    PaymentStatusService,
    PaymentReceiptPdfService,
    BillingService,
  ],
  exports: [BillingService],
})
export class BillingModule {}
