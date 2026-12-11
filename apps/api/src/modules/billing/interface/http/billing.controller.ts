import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../../../common/auth/current-user.decorator';
import { RequirePermissions } from '../../../../common/auth/require-permissions.decorator';
import { PERMISSION } from '../../../identity/domain/system-roles';
import { BillingService } from '../../application/billing.service';
import { InvoiceListQuery, PaymentListQuery, RecordPaymentRequest, UpdatePaymentRequest } from './dto/billing.dto';

@ApiTags('billing')
@ApiBearerAuth()
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('billing/capabilities')
  @RequirePermissions(PERMISSION.billingRead)
  capabilities() {
    return this.billing.capabilities();
  }

  @Get('leads/:leadId/billing')
  @RequirePermissions(PERMISSION.billingRead)
  snapshot(@CurrentUser() actor: AuthUser, @Param('leadId', ParseUUIDPipe) leadId: string) {
    return this.billing.snapshot(actor, leadId);
  }

  @Post('leads/:leadId/billing/customers/sync')
  @RequirePermissions(PERMISSION.billingSync)
  syncCustomer(@CurrentUser() actor: AuthUser, @Param('leadId', ParseUUIDPipe) leadId: string) {
    return this.billing.syncCustomer(actor, leadId);
  }

  @Post('quotations/:quotationId/billing/invoices/sync')
  @RequirePermissions(PERMISSION.billingSync)
  syncInvoice(
    @CurrentUser() actor: AuthUser,
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
  ) {
    return this.billing.syncInvoice(actor, quotationId);
  }

  @Post('billing/invoices/:invoiceId/payments/refresh')
  @RequirePermissions(PERMISSION.billingSync)
  refreshPayment(
    @CurrentUser() actor: AuthUser,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.billing.refreshPayment(actor, invoiceId);
  }

  @Get('billing/invoices')
  @RequirePermissions(PERMISSION.billingRead)
  listAccounts(@CurrentUser() actor: AuthUser, @Query() query: InvoiceListQuery) {
    return this.billing.listAccounts(actor, query);
  }

  @Get('billing/invoices/:invoiceId')
  @RequirePermissions(PERMISSION.billingRead)
  accountDetail(@CurrentUser() actor: AuthUser, @Param('invoiceId', ParseUUIDPipe) invoiceId: string) {
    return this.billing.accountDetail(actor, invoiceId);
  }

  @Post('billing/invoices/:invoiceId/payments')
  @RequirePermissions(PERMISSION.billingPaymentRecord)
  recordPayment(
    @CurrentUser() actor: AuthUser,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: RecordPaymentRequest,
  ) {
    return this.billing.recordPayment(actor, invoiceId, dto);
  }

  @Get('billing/payments')
  @RequirePermissions(PERMISSION.billingRead)
  listPayments(@CurrentUser() actor: AuthUser, @Query() query: PaymentListQuery) {
    return this.billing.listPayments(actor, query);
  }

  @Patch('billing/payments/:paymentId')
  @RequirePermissions(PERMISSION.billingPaymentRecord)
  updatePayment(
    @CurrentUser() actor: AuthUser,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: UpdatePaymentRequest,
  ) {
    return this.billing.updatePayment(actor, paymentId, dto);
  }

  @Get('billing/payments/:paymentId/receipt-pdf')
  @RequirePermissions(PERMISSION.billingRead)
  async receiptPdf(
    @CurrentUser() actor: AuthUser,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, filename } = await this.billing.receiptPdf(actor, paymentId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    });
    return new StreamableFile(buffer);
  }
}
