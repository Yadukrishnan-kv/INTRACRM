import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditWriter, trackPayload } from '../../audit/application/audit.writer';
import { TRACK_ACTION, TRACK_RESOURCE } from '../../audit/domain/track-events';
import { formatYmd } from '../../tasks/domain/zoned-day';
import { computeDeliveryCountdown } from '../domain/order';
import { OrderListQuery, UpdateOrderRequest } from '../interface/http/dto/order.dto';

const orderInclude = {
  quotation: {
    select: {
      quotationNumber: true,
      totalMinor: true,
      currency: true,
      lead: { select: { customerName: true, primaryPhone: true } },
    },
  },
  invoice: { select: { invoiceNumber: true, paymentStatus: true } },
  assignee: { select: { id: true, user: { select: { fullName: true } } } },
} satisfies Prisma.OrderInclude;

type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const dateYmd = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriter,
  ) {}

  /** Called once a quotation is marked Won — idempotent, so a retry or an
   * already-backfilled order is never duplicated. */
  async ensureForWonQuotation(actor: AuthUser, quotationId: string): Promise<void> {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.order.findFirst({ where: { quotationId, deletedAt: null } });
    if (existing) {
      return;
    }
    const quotation = await this.prisma.quotation.findFirst({
      where: { id: quotationId, tenantId, deletedAt: null },
      select: { id: true, leadId: true, assignedToMembershipId: true, wonAt: true },
    });
    if (!quotation) {
      return;
    }
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { quotationId, tenantId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const firstPayment = invoice
      ? await this.prisma.billingPayment.findFirst({
          where: { invoiceId: invoice.id, deletedAt: null },
          orderBy: { paidOn: 'asc' },
          select: { paidOn: true },
        })
      : null;
    await this.prisma.order.create({
      data: {
        tenantId,
        leadId: quotation.leadId,
        quotationId: quotation.id,
        ...(invoice ? { invoiceId: invoice.id } : {}),
        assignedToMembershipId: quotation.assignedToMembershipId,
        orderConfirmedOn: quotation.wonAt ?? new Date(),
        ...(firstPayment ? { advancePaymentReceivedOn: firstPayment.paidOn } : {}),
        createdBy: actor.userId,
        updatedBy: actor.userId,
      },
    });
  }

  async list(actor: AuthUser, query: OrderListQuery) {
    const tenantId = this.requireTenant(actor);
    const timeZone = await this.tenantZone(tenantId);
    const todayYmd = formatYmd(new Date(), timeZone);
    const today = new Date(`${todayYmd}T00:00:00.000Z`);
    const where: Prisma.OrderWhereInput = { tenantId, deletedAt: null };
    if (query.assignedToMembershipId) {
      where.assignedToMembershipId = query.assignedToMembershipId;
    }
    if (query.from || query.to) {
      where.expectedDeliveryOn = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
    }
    if (query.state === 'delivered') {
      where.actualDeliveryOn = { not: null };
    } else if (query.state === 'unscheduled') {
      where.actualDeliveryOn = null;
      where.expectedDeliveryOn = null;
    } else if (query.state === 'overdue') {
      where.actualDeliveryOn = null;
      where.expectedDeliveryOn = { not: null, lt: today };
    } else if (query.state === 'due_today') {
      where.actualDeliveryOn = null;
      where.expectedDeliveryOn = today;
    } else if (query.state === 'upcoming') {
      where.actualDeliveryOn = null;
      where.expectedDeliveryOn = { gt: today };
    }
    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { quotation: { quotationNumber: { contains: q, mode: 'insensitive' } } },
        { quotation: { lead: { customerName: { contains: q, mode: 'insensitive' } } } },
        { invoice: { invoiceNumber: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const rows = await this.prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: [
        { actualDeliveryOn: { sort: 'asc', nulls: 'first' } },
        { expectedDeliveryOn: { sort: 'asc', nulls: 'last' } },
      ],
      take: 2000,
    });
    return { data: rows.map((row) => this.toView(row, todayYmd)) };
  }

  async get(actor: AuthUser, orderId: string) {
    const tenantId = this.requireTenant(actor);
    const timeZone = await this.tenantZone(tenantId);
    const todayYmd = formatYmd(new Date(), timeZone);
    const row = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId, deletedAt: null },
      include: orderInclude,
    });
    if (!row) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Order not found', { code: ErrorCodes.NOT_FOUND });
    }
    return this.toView(row, todayYmd);
  }

  async update(actor: AuthUser, orderId: string, dto: UpdateOrderRequest) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.order.findFirst({ where: { id: orderId, tenantId, deletedAt: null } });
    if (!existing) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Order not found', { code: ErrorCodes.NOT_FOUND });
    }
    if (dto.version != null && dto.version !== existing.version) {
      throw new AppException(HttpStatus.CONFLICT, 'Order was updated by someone else', {
        code: ErrorCodes.STALE_VERSION,
      });
    }
    const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        ...(dto.orderConfirmedOn !== undefined ? { orderConfirmedOn: toDate(dto.orderConfirmedOn) } : {}),
        ...(dto.advancePaymentReceivedOn !== undefined
          ? { advancePaymentReceivedOn: dto.advancePaymentReceivedOn === null ? null : toDate(dto.advancePaymentReceivedOn) }
          : {}),
        ...(dto.expectedDeliveryOn !== undefined
          ? { expectedDeliveryOn: dto.expectedDeliveryOn === null ? null : toDate(dto.expectedDeliveryOn) }
          : {}),
        ...(dto.actualDeliveryOn !== undefined
          ? { actualDeliveryOn: dto.actualDeliveryOn === null ? null : toDate(dto.actualDeliveryOn) }
          : {}),
        ...(dto.assignedToMembershipId !== undefined ? { assignedToMembershipId: dto.assignedToMembershipId } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        updatedBy: actor.userId,
        version: { increment: 1 },
      },
      include: orderInclude,
    });
    await this.audit.record({
      tenantId,
      actor,
      action: TRACK_ACTION.update,
      resourceType: TRACK_RESOURCE.order,
      resourceId: updated.id,
      after: trackPayload(`Order for ${updated.quotation.quotationNumber} updated`, {
        quotationNumber: updated.quotation.quotationNumber,
        expectedDeliveryOn: dateYmd(updated.expectedDeliveryOn),
        actualDeliveryOn: dateYmd(updated.actualDeliveryOn),
      }),
    });
    const timeZone = await this.tenantZone(tenantId);
    return this.toView(updated, formatYmd(new Date(), timeZone));
  }

  private toView(row: OrderRow, todayYmd: string) {
    const expectedDeliveryOn = dateYmd(row.expectedDeliveryOn);
    const actualDeliveryOn = dateYmd(row.actualDeliveryOn);
    return {
      id: row.id,
      leadId: row.leadId,
      quotationId: row.quotationId,
      quotationNumber: row.quotation.quotationNumber,
      invoiceId: row.invoiceId,
      invoiceNumber: row.invoice?.invoiceNumber ?? null,
      invoicePaymentStatus: row.invoice?.paymentStatus ?? null,
      customerName: row.quotation.lead?.customerName ?? null,
      customerPhone: row.quotation.lead?.primaryPhone ?? null,
      totalMinor: Number(row.quotation.totalMinor),
      currency: row.quotation.currency,
      assigneeMembershipId: row.assignedToMembershipId,
      assigneeName: row.assignee?.user.fullName ?? null,
      orderConfirmedOn: dateYmd(row.orderConfirmedOn)!,
      advancePaymentReceivedOn: dateYmd(row.advancePaymentReceivedOn),
      expectedDeliveryOn,
      actualDeliveryOn,
      notes: row.notes,
      version: row.version,
      countdown: computeDeliveryCountdown(expectedDeliveryOn, actualDeliveryOn, todayYmd),
    };
  }

  private async tenantZone(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findFirst({ where: { id: tenantId, deletedAt: null }, select: { timezone: true } });
    return tenant?.timezone ?? 'Asia/Kolkata';
  }

  private requireTenant(actor: AuthUser): string {
    if (!actor.tenantId) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Tenant required', { code: ErrorCodes.TENANT_REQUIRED });
    }
    return actor.tenantId;
  }
}
