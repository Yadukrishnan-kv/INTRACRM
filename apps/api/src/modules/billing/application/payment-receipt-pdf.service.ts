import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { parseQuotationSettings } from '../../quotations/domain/quotation-settings';
import { buildReceiptPdf } from './receipt-pdf';

@Injectable()
export class PaymentReceiptPdfService {
  constructor(private readonly prisma: PrismaService) {}

  async build(actor: AuthUser, paymentId: string) {
    const tenantId = this.requireTenant(actor);
    const payment = await this.prisma.billingPayment.findFirst({
      where: { id: paymentId, tenantId, deletedAt: null },
    });
    if (!payment) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Payment not found', { code: ErrorCodes.NOT_FOUND });
    }
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: payment.invoiceId, tenantId, deletedAt: null },
    });
    if (!invoice?.quotationId) {
      throw new AppException(HttpStatus.CONFLICT, 'No quotation linked to this invoice', {
        code: ErrorCodes.CONFLICT,
      });
    }
    const row = await this.prisma.quotation.findFirst({
      where: { id: invoice.quotationId, tenantId, deletedAt: null },
      select: { leadId: true },
    });
    if (!row) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Quotation not found', { code: ErrorCodes.NOT_FOUND });
    }
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, settings: true },
    });
    const lead = await this.prisma.lead.findFirst({
      where: { id: row.leadId, tenantId },
      select: { customerName: true, primaryPhone: true, city: true },
    });
    const settings = parseQuotationSettings(tenant?.settings);
    const buffer = await buildReceiptPdf({
      tenantName: tenant?.name ?? '',
      companyName: settings.companyName,
      logoDataUrl: settings.logoDataUrl,
      receiptNumber: payment.externalId,
      paidOn: payment.paidOn.toISOString(),
      customerName: lead?.customerName ?? null,
      customerPhone: lead?.primaryPhone ?? null,
      location: lead?.city ?? null,
      invoiceNumber: invoice.invoiceNumber,
      amountPaidMinor: Number(payment.amountMinor),
      method: payment.method,
      note: payment.note,
      totalMinor: Number(invoice.totalMinor),
    });
    return { buffer, filename: `${payment.externalId}.pdf` };
  }

  private requireTenant(actor: AuthUser): string {
    if (!actor.tenantId) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Tenant required', {
        code: ErrorCodes.TENANT_REQUIRED,
      });
    }
    return actor.tenantId;
  }
}
