import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { TIMELINE_EVENT } from '../../activities/domain/timeline-events';
import { TimelineWriter } from '../../activities/application/timeline.writer';
import { AuditWriter, trackPayload } from '../../audit/application/audit.writer';
import { TRACK_ACTION, TRACK_RESOURCE } from '../../audit/domain/track-events';
import {
  applyPaymentBalance,
  BILLING_DIRECTION,
  BILLING_RESOURCE,
  derivePaymentStatus,
  INVOICE_STATUS,
  PAYMENT_STATUS,
  PaymentDraft,
  SYNC_STATUS,
} from '../domain/billing';
import { BillingGateway } from './billing.gateway';
import { InvoiceSyncService } from './invoice-sync.service';

@Injectable()
export class PaymentStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: BillingGateway,
    private readonly invoices: InvoiceSyncService,
    private readonly timeline: TimelineWriter,
    private readonly audit: AuditWriter,
  ) {}

  async refreshInvoice(actor: AuthUser, invoiceId: string) {
    const tenantId = this.requireTenant(actor);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: invoiceId, tenantId, deletedAt: null },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
    }
    const pulled = await this.gateway.fetchPayments(invoice.externalId);
    if (!pulled.ok) {
      await this.prisma.billingInvoice.update({
        where: { id: invoice.id },
        data: {
          syncStatus: SYNC_STATUS.failed,
          lastError: pulled.error,
          updatedBy: actor.membershipId ? actor.userId : null,
          version: { increment: 1 },
        },
      });
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, pulled.error ?? 'Billing gateway unreachable', {
        code: ErrorCodes.SERVICE_UNAVAILABLE,
      });
    }
    for (const payment of pulled.payments) {
      if (!payment.externalId || !payment.paidOn) {
        continue;
      }
      await this.recordPayment(actor, invoice.id, {
        invoiceExternalId: invoice.externalId,
        paymentExternalId: payment.externalId,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paidOn: payment.paidOn,
        method: payment.method,
        status: payment.status,
      });
    }
    const paid = await this.paidTotal(invoice.id);
    const totalMinor = pulled.invoice?.totalMinor ?? Number(invoice.totalMinor);
    const balanceMinor = pulled.invoice?.balanceMinor ?? applyPaymentBalance(totalMinor, paid);
    const invoiceStatus = pulled.invoice?.status ?? invoice.status;
    const invoiceView = await this.recalculate(actor, invoice.id, {
      invoiceStatus,
      totalMinor,
      balanceMinor,
    });
    await this.audit.record({
      tenantId,
      actor,
      action: TRACK_ACTION.update,
      resourceType: TRACK_RESOURCE.billingInvoice,
      resourceId: invoice.id,
      after: trackPayload(`Invoice ${invoiceView.invoiceNumber} payments refreshed`, {
        paymentStatus: invoiceView.paymentStatus,
        balanceMinor: invoiceView.balanceMinor,
      }),
    });
    return invoiceView;
  }

  /**
   * Manual payment entry for tenants with no external billing gateway: the invoice's
   * balance can only ever change through here or `applyInbound` (webhook-driven), since
   * `refreshInvoice` has nothing to pull from in manual mode.
   */
  async recordManual(
    actor: AuthUser,
    invoiceId: string,
    input: { amountMinor: number; method: string | null; paidOn: string; note: string | null },
  ) {
    const tenantId = this.requireTenant(actor);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: invoiceId, tenantId, deletedAt: null },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
    }
    if (invoice.status === INVOICE_STATUS.cancelled || invoice.status === INVOICE_STATUS.void) {
      throw new AppException(HttpStatus.CONFLICT, 'This invoice has been cancelled', { code: ErrorCodes.CONFLICT });
    }
    if (input.amountMinor <= 0) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Amount must be greater than zero', {
        code: ErrorCodes.BAD_REQUEST,
      });
    }
    if (input.amountMinor > Number(invoice.balanceMinor)) {
      throw new AppException(HttpStatus.CONFLICT, 'Amount exceeds the outstanding balance', {
        code: ErrorCodes.CONFLICT,
      });
    }
    const paymentCount = await this.prisma.billingPayment.count({ where: { invoiceId, deletedAt: null } });
    const receiptNumber = `${invoice.invoiceNumber}-P${String(paymentCount + 1).padStart(2, '0')}`;
    const payment = await this.recordPayment(actor, invoice.id, {
      invoiceExternalId: invoice.externalId,
      paymentExternalId: receiptNumber,
      amountMinor: input.amountMinor,
      currency: invoice.currency,
      paidOn: input.paidOn,
      method: input.method,
      status: PAYMENT_STATUS.paid,
      note: input.note,
    });
    const paid = await this.paidTotal(invoice.id);
    const invoiceView = await this.recalculate(actor, invoice.id, {
      invoiceStatus: invoice.status,
      totalMinor: Number(invoice.totalMinor),
      balanceMinor: applyPaymentBalance(Number(invoice.totalMinor), paid),
    });
    await this.audit.record({
      tenantId,
      actor,
      action: TRACK_ACTION.create,
      resourceType: TRACK_RESOURCE.billingPayment,
      resourceId: payment.id,
      after: trackPayload(
        `Payment of ${invoice.currency} ${(input.amountMinor / 100).toFixed(2)} recorded`,
        {
          invoiceId: invoice.id,
          amountMinor: input.amountMinor,
          currency: invoice.currency,
          method: input.method,
        },
      ),
    });
    return { invoice: invoiceView, payment: this.toPaymentView(payment) };
  }

  /** Corrects a manually-recorded payment entry (amount/method/date/note). Gateway-synced payments can't be edited here. */
  async updateManual(
    actor: AuthUser,
    paymentId: string,
    input: { amountMinor: number; method: string | null; paidOn: string; note: string | null; version?: number },
  ) {
    const tenantId = this.requireTenant(actor);
    const payment = await this.prisma.billingPayment.findFirst({
      where: { id: paymentId, tenantId, deletedAt: null },
    });
    if (!payment) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Payment not found', { code: ErrorCodes.NOT_FOUND });
    }
    if (payment.provider !== 'manual') {
      throw new AppException(HttpStatus.CONFLICT, 'Only manually recorded payments can be edited', {
        code: ErrorCodes.CONFLICT,
      });
    }
    if (input.version != null && input.version !== payment.version) {
      throw new AppException(HttpStatus.CONFLICT, 'Payment was updated by someone else', {
        code: ErrorCodes.STALE_VERSION,
      });
    }
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: payment.invoiceId, tenantId, deletedAt: null },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
    }
    if (invoice.status === INVOICE_STATUS.cancelled || invoice.status === INVOICE_STATUS.void) {
      throw new AppException(HttpStatus.CONFLICT, 'This invoice has been cancelled', { code: ErrorCodes.CONFLICT });
    }
    if (input.amountMinor <= 0) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Amount must be greater than zero', {
        code: ErrorCodes.BAD_REQUEST,
      });
    }
    const others = await this.prisma.billingPayment.findMany({
      where: { invoiceId: invoice.id, deletedAt: null, id: { not: paymentId } },
      select: { amountMinor: true },
    });
    const othersTotal = others.reduce((sum, row) => sum + Number(row.amountMinor), 0);
    if (othersTotal + input.amountMinor > Number(invoice.totalMinor)) {
      throw new AppException(HttpStatus.CONFLICT, 'Amount exceeds the invoice total', { code: ErrorCodes.CONFLICT });
    }
    const updated = await this.prisma.billingPayment.update({
      where: { id: paymentId },
      data: {
        amountMinor: BigInt(input.amountMinor),
        method: input.method,
        note: input.note,
        paidOn: new Date(`${input.paidOn}T00:00:00.000Z`),
        updatedBy: actor.membershipId ? actor.userId : null,
        version: { increment: 1 },
      },
    });
    const paid = await this.paidTotal(invoice.id);
    const invoiceView = await this.recalculate(actor, invoice.id, {
      invoiceStatus: invoice.status,
      totalMinor: Number(invoice.totalMinor),
      balanceMinor: applyPaymentBalance(Number(invoice.totalMinor), paid),
    });
    await this.audit.record({
      tenantId,
      actor,
      action: TRACK_ACTION.update,
      resourceType: TRACK_RESOURCE.billingPayment,
      resourceId: updated.id,
      after: trackPayload(`Payment updated to ${invoice.currency} ${(input.amountMinor / 100).toFixed(2)}`, {
        invoiceId: invoice.id,
        amountMinor: input.amountMinor,
        currency: invoice.currency,
        method: input.method,
      }),
    });
    return { invoice: invoiceView, payment: this.toPaymentView(updated) };
  }

  async applyInbound(actor: AuthUser, draft: PaymentDraft) {
    const tenantId = this.requireTenant(actor);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { tenantId, externalId: draft.invoiceExternalId, deletedAt: null },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found for payment', {
        code: ErrorCodes.NOT_FOUND,
      });
    }
    const payment = await this.recordPayment(actor, invoice.id, draft);
    const paid = await this.paidTotal(invoice.id);
    const invoiceView = await this.recalculate(actor, invoice.id, {
      invoiceStatus: invoice.status,
      totalMinor: Number(invoice.totalMinor),
      balanceMinor: applyPaymentBalance(Number(invoice.totalMinor), paid),
    });
    await this.audit.record({
      tenantId,
      actor,
      action: TRACK_ACTION.create,
      resourceType: TRACK_RESOURCE.billingPayment,
      resourceId: payment.id,
      after: trackPayload(
        `Inbound payment of ${draft.currency} ${(draft.amountMinor / 100).toFixed(2)} recorded`,
        {
          invoiceId: invoice.id,
          amountMinor: draft.amountMinor,
          currency: draft.currency,
          provider: invoice.provider,
        },
      ),
    });
    return invoiceView;
  }

  toPaymentView(row: {
    id: string;
    invoiceId: string;
    provider: string;
    externalId: string;
    amountMinor: bigint;
    currency: string;
    method: string | null;
    status: string | null;
    note?: string | null;
    paidOn: Date;
    receivedAt: Date;
    version?: number;
  }) {
    return {
      id: row.id,
      invoiceId: row.invoiceId,
      version: row.version ?? 1,
      provider: row.provider,
      externalId: row.externalId,
      amountMinor: Number(row.amountMinor),
      currency: row.currency,
      method: row.method,
      status: row.status,
      note: row.note ?? null,
      paidOn: row.paidOn.toISOString().slice(0, 10),
      receivedAt: row.receivedAt.toISOString(),
    };
  }

  private async recordPayment(actor: AuthUser, invoiceId: string, draft: PaymentDraft) {
    const tenantId = this.requireTenant(actor);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { id: invoiceId, tenantId, deletedAt: null },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Invoice not found', { code: ErrorCodes.NOT_FOUND });
    }
    const existing = await this.prisma.billingPayment.findFirst({
      where: {
        tenantId,
        provider: invoice.provider,
        externalId: draft.paymentExternalId,
        deletedAt: null,
      },
    });
    if (existing) {
      return existing;
    }
    const created = await this.prisma.billingPayment.create({
      data: {
        tenantId,
        invoiceId,
        provider: invoice.provider,
        externalId: draft.paymentExternalId,
        amountMinor: BigInt(draft.amountMinor),
        currency: draft.currency,
        method: draft.method,
        status: draft.status,
        note: draft.note ?? null,
        paidOn: new Date(`${draft.paidOn}T00:00:00.000Z`),
        createdBy: actor.membershipId ? actor.userId : null,
        updatedBy: actor.membershipId ? actor.userId : null,
      },
    });
    await this.prisma.billingSyncJob.create({
      data: {
        tenantId,
        resource: BILLING_RESOURCE.payment,
        direction: BILLING_DIRECTION.inbound,
        provider: invoice.provider,
        localId: created.id,
        externalId: created.externalId,
        status: SYNC_STATUS.synced,
      },
    });
    if (actor.membershipId) {
      await this.timeline.record({
        tenantId,
        leadId: invoice.leadId,
        actor,
        eventCode: TIMELINE_EVENT.paymentReceived,
        subject: 'Payment received',
        body: `${draft.currency} ${(draft.amountMinor / 100).toFixed(2)}`,
        metadata: { invoiceId, externalId: draft.paymentExternalId, amountMinor: draft.amountMinor },
      });
    }
    return created;
  }

  private async recalculate(
    actor: AuthUser,
    invoiceId: string,
    snapshot: { invoiceStatus: string; totalMinor: number; balanceMinor: number },
  ) {
    const invoice = await this.prisma.billingInvoice.findFirstOrThrow({ where: { id: invoiceId } });
    const paymentStatus = derivePaymentStatus({
      invoiceStatus: snapshot.invoiceStatus,
      totalMinor: snapshot.totalMinor,
      balanceMinor: snapshot.balanceMinor,
      dueOn: invoice.dueOn,
    });
    const updated = await this.prisma.billingInvoice.update({
      where: { id: invoice.id },
      data: {
        status: snapshot.invoiceStatus,
        paymentStatus,
        totalMinor: BigInt(snapshot.totalMinor),
        balanceMinor: BigInt(snapshot.balanceMinor),
        paidAt: paymentStatus === PAYMENT_STATUS.paid ? invoice.paidAt ?? new Date() : invoice.paidAt,
        syncStatus: SYNC_STATUS.synced,
        lastSyncedAt: new Date(),
        lastError: null,
        updatedBy: actor.membershipId ? actor.userId : null,
        version: { increment: 1 },
      },
    });
    return this.invoices.toView(updated);
  }

  private async paidTotal(invoiceId: string): Promise<number> {
    const payments = await this.prisma.billingPayment.findMany({
      where: { invoiceId, deletedAt: null },
      select: { amountMinor: true },
    });
    return payments.reduce((sum, row) => sum + Number(row.amountMinor), 0);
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
