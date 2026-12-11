import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PinoLogger } from '../../../common/logging/pino-logger';
import { buildPageMeta, decodeCursor, DEFAULT_PAGE_LIMIT, encodeCursor } from '../../../common/pagination/cursor-page';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  InvoiceListQuery,
  PaymentListQuery,
  PaymentsReportQuery,
  RecordPaymentRequest,
  UpdatePaymentRequest,
} from '../interface/http/dto/billing.dto';
import {
  BILLING_WEBHOOK_EVENT,
  BillingWebhookEvent,
  PaymentDraft,
  verifyHmacSha256,
} from '../domain/billing';
import { summarizePayments } from '../domain/payment-report';
import { BillingGateway } from './billing.gateway';
import { CustomerSyncService } from './customer-sync.service';
import { InvoiceSyncService } from './invoice-sync.service';
import { PaymentReceiptPdfService } from './payment-receipt-pdf.service';
import { PaymentStatusService } from './payment-status.service';

const accountListInclude = {
  quotation: {
    select: {
      quotationNumber: true,
      wonAt: true,
      lead: { select: { customerName: true } },
      assignee: { select: { user: { select: { fullName: true } } } },
    },
  },
} satisfies Prisma.BillingInvoiceInclude;

type AccountListRow = Prisma.BillingInvoiceGetPayload<{ include: typeof accountListInclude }>;

const paymentListInclude = {
  invoice: {
    select: {
      invoiceNumber: true,
      paymentStatus: true,
      quotation: {
        select: {
          quotationNumber: true,
          lead: { select: { customerName: true } },
          assignee: { select: { user: { select: { fullName: true } } } },
        },
      },
    },
  },
} satisfies Prisma.BillingPaymentInclude;

type PaymentListRow = Prisma.BillingPaymentGetPayload<{ include: typeof paymentListInclude }>;

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: BillingGateway,
    private readonly customers: CustomerSyncService,
    private readonly invoices: InvoiceSyncService,
    private readonly payments: PaymentStatusService,
    private readonly receipts: PaymentReceiptPdfService,
    private readonly logger: PinoLogger,
  ) {}

  capabilities() {
    return this.gateway.capabilities();
  }

  async snapshot(actor: AuthUser, leadId: string) {
    const tenantId = this.requireTenant(actor);
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!lead) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Lead not found', { code: ErrorCodes.NOT_FOUND });
    }
    const customer = await this.prisma.billingCustomer.findFirst({
      where: { tenantId, leadId, deletedAt: null },
    });
    const invoices = await this.prisma.billingInvoice.findMany({
      where: { tenantId, leadId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        payments: { where: { deletedAt: null }, orderBy: { paidOn: 'desc' } },
      },
    });
    return {
      customer: customer ? this.customers.toView(customer) : null,
      invoices: invoices.map((invoice) => ({
        ...this.invoices.toView(invoice),
        payments: invoice.payments.map((payment) => this.payments.toPaymentView(payment)),
      })),
    };
  }

  syncCustomer(actor: AuthUser, leadId: string) {
    return this.customers.syncLead(actor, leadId);
  }

  syncInvoice(actor: AuthUser, quotationId: string) {
    return this.invoices.syncQuotation(actor, quotationId);
  }

  refreshPayment(actor: AuthUser, invoiceId: string) {
    return this.payments.refreshInvoice(actor, invoiceId);
  }

  /** The Accounts list: every won quotation that has an invoice, tenant-wide. */
  async listAccounts(actor: AuthUser, query: InvoiceListQuery) {
    const tenantId = this.requireTenant(actor);
    const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
    const where: Prisma.BillingInvoiceWhereInput = { tenantId, deletedAt: null };
    if (query.paymentStatus) {
      where.paymentStatus = query.paymentStatus;
    }
    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { quotation: { quotationNumber: { contains: q, mode: 'insensitive' } } },
        { quotation: { lead: { customerName: { contains: q, mode: 'insensitive' } } } },
      ];
    }
    if (query.cursor) {
      try {
        const cursor = decodeCursor(query.cursor);
        const createdAt = cursor.createdAt;
        const id = cursor.id;
        if (!createdAt || !id) {
          throw new Error('Invalid cursor');
        }
        where.AND = [
          {
            OR: [
              { createdAt: { lt: new Date(createdAt) } },
              { createdAt: new Date(createdAt), id: { lt: id } },
            ],
          },
        ];
      } catch {
        throw new AppException(HttpStatus.BAD_REQUEST, 'Invalid cursor', { code: ErrorCodes.BAD_REQUEST });
      }
    }
    const rows = await this.prisma.billingInvoice.findMany({
      where,
      include: accountListInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    return {
      data: pageRows.map((row) => this.toAccountRow(row)),
      page: buildPageMeta({
        limit,
        hasMore,
        nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id }) : null,
      }),
    };
  }

  async accountDetail(actor: AuthUser, invoiceId: string) {
    const tenantId = this.requireTenant(actor);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: invoiceId, tenantId, deletedAt: null },
      include: {
        payments: { where: { deletedAt: null }, orderBy: { paidOn: 'desc' } },
        quotation: {
          select: {
            quotationNumber: true,
            totalMinor: true,
            wonAt: true,
            lead: { select: { customerName: true } },
            assignee: { select: { user: { select: { fullName: true } } } },
          },
        },
      },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
    }
    return {
      invoice: this.invoices.toView(invoice),
      quotation: invoice.quotation
        ? {
            quotationNumber: invoice.quotation.quotationNumber,
            customerName: invoice.quotation.lead?.customerName ?? null,
            assigneeName: invoice.quotation.assignee?.user.fullName ?? null,
            wonAt: invoice.quotation.wonAt?.toISOString() ?? null,
          }
        : null,
      payments: invoice.payments.map((payment) => this.payments.toPaymentView(payment)),
    };
  }

  async recordPayment(actor: AuthUser, invoiceId: string, dto: RecordPaymentRequest) {
    const result = await this.payments.recordManual(actor, invoiceId, {
      amountMinor: dto.amountMinor,
      method: dto.method ?? null,
      paidOn: dto.paidOn,
      note: dto.note ?? null,
    });
    return result;
  }

  async updatePayment(actor: AuthUser, paymentId: string, dto: UpdatePaymentRequest) {
    return this.payments.updateManual(actor, paymentId, {
      amountMinor: dto.amountMinor,
      method: dto.method ?? null,
      paidOn: dto.paidOn,
      note: dto.note ?? null,
      ...(dto.version !== undefined ? { version: dto.version } : {}),
    });
  }

  receiptPdf(actor: AuthUser, paymentId: string) {
    return this.receipts.build(actor, paymentId);
  }

  async paymentsReport(actor: AuthUser, query: PaymentsReportQuery) {
    const tenantId = this.requireTenant(actor);
    const where: Prisma.BillingPaymentWhereInput = { tenantId, deletedAt: null };
    if (query.from || query.to) {
      where.paidOn = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
    }
    const rows = await this.prisma.billingPayment.findMany({
      where,
      include: {
        invoice: {
          select: {
            paymentStatus: true,
            quotation: {
              select: {
                assignedToMembershipId: true,
                assignee: { select: { user: { select: { fullName: true } } } },
              },
            },
          },
        },
      },
      orderBy: { paidOn: 'desc' },
      take: 5000,
    });
    return {
      generatedAt: new Date().toISOString(),
      ...summarizePayments(
        rows.map((row) => ({
          amountMinor: Number(row.amountMinor),
          method: row.method,
          paidOn: row.paidOn.toISOString().slice(0, 10),
          invoicePaymentStatus: row.invoice.paymentStatus,
          assigneeMembershipId: row.invoice.quotation?.assignedToMembershipId ?? null,
          assigneeName: row.invoice.quotation?.assignee?.user.fullName ?? null,
        })),
      ),
    };
  }

  /** Payment history: every recorded payment, tenant-wide, newest first. */
  async listPayments(actor: AuthUser, query: PaymentListQuery) {
    const tenantId = this.requireTenant(actor);
    const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
    const where: Prisma.BillingPaymentWhereInput = { tenantId, deletedAt: null };
    if (query.method) {
      where.method = query.method;
    }
    if (query.from || query.to) {
      where.paidOn = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
    }
    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { externalId: { contains: q, mode: 'insensitive' } },
        { invoice: { invoiceNumber: { contains: q, mode: 'insensitive' } } },
        { invoice: { quotation: { quotationNumber: { contains: q, mode: 'insensitive' } } } },
        { invoice: { quotation: { lead: { customerName: { contains: q, mode: 'insensitive' } } } } },
      ];
    }
    if (query.cursor) {
      try {
        const cursor = decodeCursor(query.cursor);
        const paidOn = cursor.paidOn;
        const id = cursor.id;
        if (!paidOn || !id) {
          throw new Error('Invalid cursor');
        }
        where.AND = [
          {
            OR: [{ paidOn: { lt: new Date(paidOn) } }, { paidOn: new Date(paidOn), id: { lt: id } }],
          },
        ];
      } catch {
        throw new AppException(HttpStatus.BAD_REQUEST, 'Invalid cursor', { code: ErrorCodes.BAD_REQUEST });
      }
    }
    const rows = await this.prisma.billingPayment.findMany({
      where,
      include: paymentListInclude,
      orderBy: [{ paidOn: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    return {
      data: pageRows.map((row) => this.toPaymentRow(row)),
      page: buildPageMeta({
        limit,
        hasMore,
        nextCursor: hasMore && last ? encodeCursor({ paidOn: last.paidOn.toISOString(), id: last.id }) : null,
      }),
    };
  }

  private toPaymentRow(row: PaymentListRow) {
    return {
      id: row.id,
      invoiceId: row.invoiceId,
      invoiceNumber: row.invoice.invoiceNumber,
      quotationNumber: row.invoice.quotation?.quotationNumber ?? null,
      customerName: row.invoice.quotation?.lead?.customerName ?? null,
      assigneeName: row.invoice.quotation?.assignee?.user.fullName ?? null,
      invoicePaymentStatus: row.invoice.paymentStatus,
      externalId: row.externalId,
      amountMinor: Number(row.amountMinor),
      currency: row.currency,
      method: row.method,
      status: row.status,
      note: row.note,
      paidOn: row.paidOn.toISOString().slice(0, 10),
      receivedAt: row.receivedAt.toISOString(),
    };
  }

  private toAccountRow(row: AccountListRow) {
    return {
      id: row.id,
      quotationId: row.quotationId,
      quotationNumber: row.quotation?.quotationNumber ?? null,
      customerName: row.quotation?.lead?.customerName ?? null,
      assigneeName: row.quotation?.assignee?.user.fullName ?? null,
      invoiceNumber: row.invoiceNumber,
      status: row.status,
      paymentStatus: row.paymentStatus,
      currency: row.currency,
      totalMinor: Number(row.totalMinor),
      balanceMinor: Number(row.balanceMinor),
      wonAt: row.quotation?.wonAt?.toISOString() ?? null,
      issuedOn: row.issuedOn?.toISOString().slice(0, 10) ?? null,
    };
  }

  async syncWonQuotation(actor: AuthUser, quotationId: string) {
    try {
      const invoice = await this.invoices.syncQuotation(actor, quotationId);
      return { invoice, warning: invoice.warning };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Billing sync failed';
      this.logger.warn(`Won quotation billing sync failed: ${message}`);
      return { invoice: null, warning: message };
    }
  }

  async handleWebhook(input: {
    provider: string;
    rawBody: Buffer | string;
    signature: string | undefined;
    event: BillingWebhookEvent;
    tenantId: string;
    customer?: { externalId: string; displayName?: string; phoneE164?: string; email?: string; city?: string };
    invoice?: {
      externalId: string;
      invoiceNumber?: string;
      status?: string;
      totalMinor?: number;
      balanceMinor?: number;
      currency?: string;
    };
    payment?: PaymentDraft;
  }) {
    const secret = this.gateway.webhookSecret();
    if (!secret || !verifyHmacSha256(input.rawBody, secret, input.signature)) {
      throw new AppException(HttpStatus.UNAUTHORIZED, 'Invalid billing webhook signature', {
        code: ErrorCodes.UNAUTHORIZED,
      });
    }
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: input.tenantId, deletedAt: null },
    });
    if (!tenant) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Tenant not found', { code: ErrorCodes.NOT_FOUND });
    }
    const actor = await this.actorForTenant(tenant.id);
    if (input.event === BILLING_WEBHOOK_EVENT.customerUpserted && input.customer) {
      const row = await this.prisma.billingCustomer.findFirst({
        where: { tenantId: tenant.id, externalId: input.customer.externalId, deletedAt: null },
      });
      if (!row) {
        throw new AppException(HttpStatus.NOT_FOUND, 'Billing customer not found', { code: ErrorCodes.NOT_FOUND });
      }
      const updated = await this.prisma.billingCustomer.update({
        where: { id: row.id },
        data: {
          displayName: input.customer.displayName?.trim() || row.displayName,
          phoneE164: input.customer.phoneE164 ?? row.phoneE164,
          email: input.customer.email ?? row.email,
          city: input.customer.city ?? row.city,
          provider: input.provider,
          syncStatus: 'synced',
          lastSyncedAt: new Date(),
          lastError: null,
          version: { increment: 1 },
        },
      });
      return { accepted: true, customer: this.customers.toView(updated) };
    }
    if (input.event === BILLING_WEBHOOK_EVENT.invoiceUpserted && input.invoice) {
      const row = await this.prisma.billingInvoice.findFirst({
        where: { tenantId: tenant.id, externalId: input.invoice.externalId, deletedAt: null },
      });
      if (!row) {
        throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
      }
      return {
        accepted: true,
        invoice: await this.payments.refreshInvoice(actor, row.id).catch(async () => {
          const updated = await this.prisma.billingInvoice.update({
            where: { id: row.id },
            data: {
              invoiceNumber: input.invoice!.invoiceNumber ?? row.invoiceNumber,
              status: input.invoice!.status ?? row.status,
              totalMinor:
                input.invoice!.totalMinor == null ? row.totalMinor : BigInt(input.invoice!.totalMinor),
              balanceMinor:
                input.invoice!.balanceMinor == null ? row.balanceMinor : BigInt(input.invoice!.balanceMinor),
              currency: input.invoice!.currency ?? row.currency,
              syncStatus: 'synced',
              lastSyncedAt: new Date(),
              lastError: null,
              updatedBy: actor.membershipId ? actor.userId : null,
              version: { increment: 1 },
            },
          });
          return this.invoices.toView(updated);
        }),
      };
    }
    if (input.event === BILLING_WEBHOOK_EVENT.paymentRecorded && input.payment) {
      return {
        accepted: true,
        invoice: await this.payments.applyInbound(actor, input.payment),
      };
    }
    throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, 'Unsupported billing webhook event', {
      code: ErrorCodes.VALIDATION_ERROR,
    });
  }

  private async actorForTenant(tenantId: string): Promise<AuthUser> {
    const membership = await this.prisma.membership.findFirst({
      where: { tenantId, deletedAt: null, status: 'active' },
      orderBy: { createdAt: 'asc' },
    });
    return {
      userId: membership?.userId ?? tenantId,
      sessionId: 'billing-webhook',
      tenantId,
      ...(membership?.id ? { membershipId: membership.id } : {}),
    };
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
