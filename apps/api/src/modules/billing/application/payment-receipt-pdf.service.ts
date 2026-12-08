import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { parseQuotationSettings } from '../../quotations/domain/quotation-settings';
import { buildQuotationPdf } from '../../quotations/application/quotation-pdf';
import { toQuotationView } from '../../quotations/application/quotation.mapper';
import { quotationInclude } from '../../quotations/application/quotations.service';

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
      include: quotationInclude,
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
      select: { primaryPhone: true, city: true },
    });
    const view = toQuotationView(row);
    const buffer = await buildQuotationPdf({
      tenantName: tenant?.name ?? '',
      settings: parseQuotationSettings(tenant?.settings),
      quotation: {
        ...view,
        quotationNumber: payment.externalId,
        revision: 1,
        sentAt: payment.paidOn.toISOString(),
      },
      customerPhone: lead?.primaryPhone ?? null,
      location: lead?.city ?? null,
      documentLabel: 'RECEIPT',
      documentNumberLabel: 'RECEIPT NO.',
      paymentSummary: {
        invoiceNumber: invoice.invoiceNumber,
        amountPaidMinor: Number(payment.amountMinor),
        paidOn: payment.paidOn.toISOString().slice(0, 10),
        method: payment.method,
        note: payment.note,
        totalMinor: Number(invoice.totalMinor),
        balanceMinor: Number(invoice.balanceMinor),
      },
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
