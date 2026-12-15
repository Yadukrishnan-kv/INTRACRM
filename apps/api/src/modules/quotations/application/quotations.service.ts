import { HttpStatus, Injectable } from '@nestjs/common';
import { MembershipStatus, Prisma, QuotationStatus } from '@prisma/client';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { AccessPolicy } from '../../identity/domain/access.policy';
import { PERMISSION } from '../../identity/domain/system-roles';
import {
  buildPageMeta,
  decodeCursor,
  DEFAULT_PAGE_LIMIT,
  encodeCursor,
} from '../../../common/pagination/cursor-page';
import { PrismaService } from '../../../prisma/prisma.service';
import { wholeQuantity } from '../../../common/whole-quantity';
import { TIMELINE_EVENT } from '../../activities/domain/timeline-events';
import { TimelineWriter } from '../../activities/application/timeline.writer';
import { AuditWriter, trackPayload } from '../../audit/application/audit.writer';
import { TRACK_ACTION, TRACK_RESOURCE } from '../../audit/domain/track-events';
import { PipelineService } from '../../pipeline/application/pipeline.service';
import { BillingService } from '../../billing/application/billing.service';
import { OrdersService } from '../../orders/application/orders.service';
import type { PaymentsReportQuery } from '../../billing/interface/http/dto/billing.dto';
import { QuotationFollowUpService } from './quotation-follow-up.service';
import { formatYmd, startOfNextZonedDay } from '../../tasks/domain/zoned-day';
import { summarizeQuotations } from '../domain/quotation-report';
import { summarizeSales } from '../domain/sales-report';
import {
  computeQuotationTotals,
  DEFAULT_GST_BPS,
  resolveUnitPrice,
  profitAfterDiscount,
  type QuotationChargeInput as ChargeAmountInput,
} from '../domain/quotation-totals';
import {
  addDaysYmd,
  dateToYmd,
  defaultReminderSchedule,
  isClosingOverdue,
  isClosingSoon,
  predictQuotationClose,
  reminderBucket,
} from '../domain/quotation-follow-up';
import {
  canDownloadQuotationPdf,
  canSendQuotationStatus,
  canTransitionQuotation,
  isDraftQuotation,
  isPendingQuotation,
  isTerminalQuotation,
  PENDING_QUOTATION_STATUSES,
  quotationCatalog,
  QUOTATION_STATUS_LABELS,
  QuotationStatusCode,
  timestampFieldForStatus,
} from '../domain/quotation-types';
import { parseCharges, redactMargin, toQuotationView } from './quotation.mapper';
import { buildQuotationPdf } from './quotation-pdf';
import { parseQuotationSettings, parseSpecs, type QuotationSettings } from '../domain/quotation-settings';
import {
  ChangeQuotationStatusRequest,
  CreateQuotationRequest,
  QuotationChargeInput,
  QuotationItemInput,
  QuotationListQuery,
  QuotationPdfQuery as QuotationPdfOptions,
  QuotationReportQuery,
  RevertWonRequest,
  SalesReportQuery,
  ScheduleQuotationFollowUpRequest,
  SendQuotationBody,
  UpdateQuotationRequest,
  UpdateQuotationSettingsRequest,
} from '../interface/http/dto/quotation.dto';

export const quotationInclude = {
  assignee: { include: { user: true } },
  lead: {
    select: {
      id: true,
      leadNumber: true,
      title: true,
      customerName: true,
      primaryPhone: true,
      lifecycleStatus: true,
      deletedAt: true,
    },
  },
  items: {
    where: { deletedAt: null },
    include: { product: { select: { name: true } } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.QuotationInclude;

export type QuotationRow = Prisma.QuotationGetPayload<{ include: typeof quotationInclude }>;

@Injectable()
export class QuotationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly timeline: TimelineWriter,
    private readonly quotationFollowUps: QuotationFollowUpService,
    private readonly audit: AuditWriter,
    private readonly billing: BillingService,
    private readonly pipeline: PipelineService,
    private readonly orders: OrdersService,
  ) {}

  async catalog(actor: AuthUser) {
    const tenantId = this.requireTenant(actor);
    const products = await this.prisma.product.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      orderBy: { name: 'asc' },
      take: 200,
      select: {
        id: true,
        sku: true,
        name: true,
        unitPriceMinor: true,
        currency: true,
        categoryId: true,
        category: { select: { name: true, termsText: true } },
      },
    });
    return {
      ...quotationCatalog(),
      products: products.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        unitPriceMinor: product.unitPriceMinor == null ? null : Number(product.unitPriceMinor),
        currency: product.currency,
        categoryId: product.categoryId,
        categoryName: product.category?.name ?? null,
        categoryTermsText: product.category?.termsText ?? null,
      })),
      taxes: await this.listTaxes(tenantId),
      ...(await this.catalogSettings(tenantId)),
    };
  }

  private async catalogSettings(tenantId: string) {
    const { logoDataUrl: _logo, ...rest } = await this.settings(tenantId);
    return rest;
  }

  async settings(tenantId: string): Promise<QuotationSettings> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
    return parseQuotationSettings(tenant?.settings);
  }

  async getSettings(actor: AuthUser) {
    return this.settings(this.requireTenant(actor));
  }

  async updateSettings(actor: AuthUser, dto: UpdateQuotationSettingsRequest) {
    const tenantId = this.requireTenant(actor);
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
    const all = ((tenant?.settings as Record<string, unknown> | null) ?? {}) as Record<string, unknown>;
    const current = parseQuotationSettings(all);
    const next: QuotationSettings = {
      ...current,
      ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)),
    } as QuotationSettings;
    next.defaultSpecs = parseSpecs(next.defaultSpecs);
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { settings: { ...all, quotation: next } as unknown as Prisma.InputJsonValue, updatedBy: actor.userId },
    });
    return next;
  }

  private async listTaxes(tenantId: string) {
    const taxes = await this.prisma.taxRate.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return taxes.map((tax) => ({
      id: tax.id,
      code: tax.code,
      name: tax.name,
      rateBps: tax.rateBps,
      ratePercent: Math.round(tax.rateBps) / 100,
    }));
  }

  /** Counts per status plus total and open-pipeline value, for the Quotations page header. */
  async summary(actor: AuthUser) {
    const tenantId = this.requireTenant(actor);
    const groups = await this.prisma.quotation.groupBy({
      by: ['status'],
      where: { tenantId, deletedAt: null, lead: { deletedAt: null } },
      _count: { _all: true },
      _sum: { totalMinor: true },
    });
    const byStatus: Record<string, { count: number; valueMinor: number }> = {};
    let total = 0;
    let totalValueMinor = 0;
    for (const g of groups) {
      const valueMinor = Number(g._sum.totalMinor ?? 0n);
      byStatus[g.status] = { count: g._count._all, valueMinor };
      total += g._count._all;
      totalValueMinor += valueMinor;
    }
    const pending = (PENDING_QUOTATION_STATUSES as readonly string[]).reduce(
      (n, status) => n + (byStatus[status]?.count ?? 0),
      0,
    );
    return { total, pending, totalValueMinor, byStatus };
  }

  async list(actor: AuthUser, query: QuotationListQuery) {
    const tenantId = this.requireTenant(actor);
    const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
    const timeZone = await this.tenantZone(tenantId);
    const now = new Date();
    const where: Prisma.QuotationWhereInput = {
      tenantId,
      deletedAt: null,
      lead: { deletedAt: null },
    };
    if (query.leadId) {
      where.leadId = query.leadId;
    }
    if (query.assignedToMembershipId) {
      where.assignedToMembershipId = query.assignedToMembershipId;
    }
    if (query.bucket) {
      Object.assign(where, this.bucketWhere(query.bucket, now, timeZone));
    } else if (query.status) {
      where.status = query.status;
    } else if (query.pending) {
      where.status = { in: [...PENDING_QUOTATION_STATUSES] };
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
          ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
          {
            OR: [
              { createdAt: { lt: new Date(createdAt) } },
              { createdAt: new Date(createdAt), id: { lt: id } },
            ],
          },
        ];
      } catch {
        throw new AppException(HttpStatus.BAD_REQUEST, 'Invalid cursor', {
          code: ErrorCodes.BAD_REQUEST,
        });
      }
    }
    const rows = await this.prisma.quotation.findMany({
      where,
      include: quotationInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    const ctx = { now, timeZone };
    const canViewMargin = AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationViewMargin);
    return {
      data: pageRows.map((row) => {
        const view = toQuotationView(row, ctx);
        return canViewMargin ? view : redactMargin(view);
      }),
      page: buildPageMeta({
        limit,
        hasMore,
        nextCursor:
          hasMore && last
            ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
            : null,
      }),
    };
  }

  async get(actor: AuthUser, quotationId: string) {
    const tenantId = this.requireTenant(actor);
    const view = toQuotationView(await this.requireQuotation(tenantId, quotationId), {
      now: new Date(),
      timeZone: await this.tenantZone(tenantId),
    });
    return AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationViewMargin) ? view : redactMargin(view);
  }

  async listForLead(actor: AuthUser, leadId: string) {
    const tenantId = this.requireTenant(actor);
    await this.requireLead(tenantId, leadId);
    const timeZone = await this.tenantZone(tenantId);
    const rows = await this.prisma.quotation.findMany({
      where: { tenantId, leadId, deletedAt: null },
      include: quotationInclude,
      orderBy: [{ createdAt: 'desc' }],
    });
    const ctx = { now: new Date(), timeZone };
    const canViewMargin = AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationViewMargin);
    return rows.map((row) => {
      const view = toQuotationView(row, ctx);
      return canViewMargin ? view : redactMargin(view);
    });
  }

  async create(actor: AuthUser, dto: CreateQuotationRequest) {
    const tenantId = this.requireTenant(actor);
    const lead = await this.requireLead(tenantId, dto.leadId);
    const assignee = dto.assignedToMembershipId ?? lead.ownerMembershipId ?? actor.membershipId ?? null;
    if (assignee) {
      await this.requireActiveStaff(tenantId, assignee);
    }
    const settings = await this.settings(tenantId);
    const gstInclusive = dto.gstInclusive ?? true;
    const items = await this.hydrateItems(tenantId, dto.items, settings);
    const charges = this.resolveCharges(dto.charges, settings.defaultGstBps);
    const totals = computeQuotationTotals(this.lineInputs(items), {
      charges,
      discountMinor: dto.discountMinor ?? 0,
      gstInclusive,
    });
    const created = await this.prisma.$transaction(async (tx) => {
      const quotationNumber = await this.nextNumber(tx, tenantId);
      const quotation = await tx.quotation.create({
        data: {
          tenantId,
          leadId: lead.id,
          quotationNumber,
          title: emptyToNull(dto.title) ?? lead.title,
          currency: (dto.currency ?? 'INR').toUpperCase(),
          gstInclusive,
          charges: charges as unknown as Prisma.InputJsonValue,
          specs: parseSpecs(dto.specs) as unknown as Prisma.InputJsonValue,
          subtotalMinor: BigInt(totals.subtotalMinor),
          discountMinor: BigInt(totals.discountMinor),
          taxMinor: BigInt(totals.taxMinor),
          totalMinor: BigInt(totals.totalMinor),
          createdBy: actor.userId,
          updatedBy: actor.userId,
          ...(assignee ? { assignedToMembershipId: assignee } : {}),
          ...(emptyToNull(dto.notes) ? { notes: emptyToNull(dto.notes) } : {}),
          ...(emptyToNull(dto.terms) ? { terms: emptyToNull(dto.terms) } : {}),
          ...(dto.validUntilOn ? { validUntilOn: new Date(dto.validUntilOn) } : {}),
          ...(dto.expectedCloseOn ? { expectedCloseOn: dateFromYmd(dto.expectedCloseOn) } : {}),
        },
      });
      await this.writeItems(tx, {
        tenantId,
        quotationId: quotation.id,
        actorUserId: actor.userId,
        items: items,
        lines: totals.lines,
      });
      await this.timeline.record(
        {
          tenantId,
          leadId: lead.id,
          actor,
          eventCode: 'system',
          subject: 'Quotation drafted',
          body: `${quotationNumber} · INR ${(totals.totalMinor / 100).toFixed(0)}`,
          metadata: { quotationId: quotation.id, quotationNumber },
        },
        tx,
      );
      await this.audit.record(
        {
          tenantId,
          actor,
          action: TRACK_ACTION.create,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: trackPayload(`Quotation ${quotationNumber} created`, {
            number: quotationNumber,
          }),
        },
        tx,
      );
      return quotation;
    });
    return this.get(actor, created.id);
  }

  async update(actor: AuthUser, quotationId: string, dto: UpdateQuotationRequest) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    this.assertLeadNotDeleted(quotation);
    if (quotation.status === 'lost') {
      throw new AppException(HttpStatus.CONFLICT, 'A lost quotation can no longer be edited', {
        code: ErrorCodes.CONFLICT,
      });
    }
    if (quotation.status === 'won') {
      this.requireManageWonPermission(actor);
    }
    // Editing after the quotation went out keeps the previous figures as a revision.
    const isRevision = !isDraftQuotation(quotation.status);
    this.assertVersion(quotation.version, dto.version);
    if (dto.assignedToMembershipId) {
      await this.requireActiveStaff(tenantId, dto.assignedToMembershipId);
    }
    const settings = await this.settings(tenantId);
    const items = dto.items ? await this.hydrateItems(tenantId, dto.items, settings) : null;
    const charges = dto.charges
      ? this.resolveCharges(dto.charges, settings.defaultGstBps)
      : parseCharges(quotation.charges);
    const discountMinor = dto.discountMinor ?? Number(quotation.discountMinor);
    const gstInclusive = dto.gstInclusive ?? quotation.gstInclusive;
    const totals =
      items || dto.charges || dto.discountMinor !== undefined || dto.gstInclusive !== undefined
        ? computeQuotationTotals(
            this.lineInputs(items ?? this.itemsFromRows(quotation.items)),
            { charges, discountMinor, gstInclusive },
          )
        : null;
    const revisions = isRevision
      ? [...this.revisionList(quotation.revisions), this.revisionSnapshot(quotation)]
      : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          ...(isRevision
            ? {
                revision: { increment: 1 },
                revisions: revisions as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(totals ? { charges: charges as unknown as Prisma.InputJsonValue, gstInclusive } : {}),
          ...(dto.specs ? { specs: parseSpecs(dto.specs) as unknown as Prisma.InputJsonValue } : {}),
          title: dto.title !== undefined ? emptyToNull(dto.title) : quotation.title,
          notes: dto.notes !== undefined ? emptyToNull(dto.notes) : quotation.notes,
          terms: dto.terms !== undefined ? emptyToNull(dto.terms) : quotation.terms,
          validUntilOn:
            dto.validUntilOn !== undefined
              ? dto.validUntilOn
                ? new Date(dto.validUntilOn)
                : null
              : quotation.validUntilOn,
          ...(dto.expectedCloseOn !== undefined
            ? { expectedCloseOn: dto.expectedCloseOn ? dateFromYmd(dto.expectedCloseOn) : null }
            : {}),
          assignedToMembershipId: dto.assignedToMembershipId ?? quotation.assignedToMembershipId,
          ...(totals
            ? {
                subtotalMinor: BigInt(totals.subtotalMinor),
                discountMinor: BigInt(totals.discountMinor),
                taxMinor: BigInt(totals.taxMinor),
                totalMinor: BigInt(totals.totalMinor),
              }
            : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      if (totals && !items) {
        // Discount or charges changed without new lines: refresh each line's share.
        for (const [index, row] of quotation.items.entries()) {
          const line = totals.lines[index];
          if (!line) continue;
          await tx.quotationItem.update({
            where: { id: row.id },
            data: {
              discountMinor: BigInt(line.discountMinor),
              lineTotalMinor: BigInt(line.lineTotalMinor),
              updatedBy: actor.userId,
            },
          });
        }
      }
      if (items && totals) {
        await tx.quotationItem.updateMany({
          where: { quotationId: quotation.id, deletedAt: null },
          data: { deletedAt: new Date(), deletedBy: actor.userId, updatedBy: actor.userId },
        });
        await this.writeItems(tx, {
          tenantId,
          quotationId: quotation.id,
          actorUserId: actor.userId,
          items,
          lines: totals.lines,
        });
      }
      const assigneeChanged =
        Boolean(dto.assignedToMembershipId) &&
        dto.assignedToMembershipId !== quotation.assignedToMembershipId;
      await this.audit.record(
        {
          tenantId,
          actor,
          action: assigneeChanged ? TRACK_ACTION.assign : TRACK_ACTION.update,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: assigneeChanged
            ? trackPayload('Quotation reassigned', {
                number: quotation.quotationNumber,
                from: quotation.assignedToMembershipId,
                to: dto.assignedToMembershipId,
              })
            : trackPayload(
                isRevision
                  ? `Quotation ${quotation.quotationNumber} revised (revision ${quotation.revision + 1})`
                  : `Quotation ${quotation.quotationNumber} updated`,
                { number: quotation.quotationNumber },
              ),
        },
        tx,
      );
    });
    return this.get(actor, quotation.id);
  }

  async pdf(actor: AuthUser, quotationId: string, options?: QuotationPdfOptions) {
    const tenantId = this.requireTenant(actor);
    const row = await this.requireQuotation(tenantId, quotationId);
    if (!canDownloadQuotationPdf(row.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'The PDF is available while the quotation is in draft, or once it is approved', {
        code: ErrorCodes.CONFLICT,
      });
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
    const canViewMargin = AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationViewMargin);
    const buffer = await buildQuotationPdf({
      tenantName: tenant?.name ?? '',
      settings: parseQuotationSettings(tenant?.settings),
      quotation: view,
      customerPhone: lead?.primaryPhone ?? null,
      location: lead?.city ?? null,
      hideDpMargin: canViewMargin ? options?.hideDpMargin ?? false : true,
      hideProfit: canViewMargin ? options?.hideProfit ?? false : true,
    });
    return { buffer, filename: `${row.quotationNumber}-R${row.revision}.pdf` };
  }

  /** "Convert to Invoice" download — same document as the quotation PDF, headed as an invoice. */
  async invoicePdf(actor: AuthUser, quotationId: string, options?: QuotationPdfOptions) {
    const tenantId = this.requireTenant(actor);
    const row = await this.requireQuotation(tenantId, quotationId);
    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { tenantId, quotationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!invoice) {
      throw new AppException(HttpStatus.CONFLICT, 'No invoice has been generated for this quotation yet', {
        code: ErrorCodes.CONFLICT,
      });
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
    const canViewMargin = AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationViewMargin);
    const buffer = await buildQuotationPdf({
      tenantName: tenant?.name ?? '',
      settings: parseQuotationSettings(tenant?.settings),
      quotation: {
        ...view,
        quotationNumber: invoice.invoiceNumber,
        revision: 1,
        sentAt: (invoice.issuedOn ?? row.wonAt ?? new Date()).toISOString(),
      },
      customerPhone: lead?.primaryPhone ?? null,
      location: lead?.city ?? null,
      documentLabel: 'INVOICE',
      documentNumberLabel: 'INVOICE NO.',
      hideDpMargin: canViewMargin ? options?.hideDpMargin ?? false : true,
      hideProfit: canViewMargin ? options?.hideProfit ?? false : true,
    });
    return { buffer, filename: `${invoice.invoiceNumber}.pdf` };
  }

  async send(actor: AuthUser, quotationId: string, dto: SendQuotationBody) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    this.assertLeadNotDeleted(quotation);
    if (!canSendQuotationStatus(quotation.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'Only a draft quotation can be sent', {
        code: ErrorCodes.CONFLICT,
      });
    }
    this.assertVersion(quotation.version, dto.version);
    const now = new Date();
    const timeZone = await this.tenantZone(tenantId);
    const schedule = defaultReminderSchedule({
      now,
      timeZone,
      validUntilOn: quotation.validUntilOn,
      expectedCloseOn: dto.expectedCloseOn ?? quotation.expectedCloseOn,
    });
    // Whoever actually sends a draft to the customer becomes its owner, so sales
    // achievement/target credit follows the person who closed it — not whoever
    // originally drafted it (e.g. an Admin handing off to a Salesperson).
    const claimsOwnership =
      Boolean(actor.membershipId) && actor.membershipId !== quotation.assignedToMembershipId;
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          status: QuotationStatus.sent,
          sentAt: now,
          notes: dto.notes !== undefined ? emptyToNull(dto.notes) : quotation.notes,
          nextFollowUpAt: dto.nextFollowUpAt
            ? new Date(dto.nextFollowUpAt)
            : (quotation.nextFollowUpAt ?? schedule.nextFollowUpAt),
          remindAt: quotation.remindAt ?? schedule.remindAt,
          expectedCloseOn: quotation.expectedCloseOn ?? dateFromYmd(schedule.expectedCloseOn),
          ...(claimsOwnership ? { assignedToMembershipId: actor.membershipId } : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      await this.timeline.record(
        {
          tenantId,
          leadId: quotation.leadId,
          actor,
          eventCode: TIMELINE_EVENT.quotationSent,
          subject: 'Quotation Sent',
          body: `${quotation.quotationNumber} · ${quotation.currency} ${(Number(quotation.totalMinor) / 100).toFixed(0)}`,
          metadata: { quotationId: quotation.id, quotationNumber: quotation.quotationNumber },
        },
        tx,
      );
      await this.audit.record(
        {
          tenantId,
          actor,
          action: TRACK_ACTION.statusChange,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: trackPayload(`${quotation.quotationNumber} sent`, {
            number: quotation.quotationNumber,
            from: quotation.status,
            to: QuotationStatus.sent,
          }),
        },
        tx,
      );
      if (claimsOwnership) {
        await this.audit.record(
          {
            tenantId,
            actor,
            action: TRACK_ACTION.assign,
            resourceType: TRACK_RESOURCE.quotation,
            resourceId: quotation.id,
            after: trackPayload('Quotation claimed by sender', {
              number: quotation.quotationNumber,
              from: quotation.assignedToMembershipId,
              to: actor.membershipId,
            }),
          },
          tx,
        );
      }
      await this.pipeline.syncFromQuotation(tx, actor, {
        tenantId,
        leadId: quotation.leadId,
        quotationId: quotation.id,
        quotationNumber: quotation.quotationNumber,
        quotationStatus: QuotationStatus.sent,
        totalMinor: quotation.totalMinor,
      });
    });
    await this.quotationFollowUps.notifyPendingQuotation(tenantId, quotation.id);
    return this.get(actor, quotation.id);
  }

  async changeStatus(actor: AuthUser, quotationId: string, dto: ChangeQuotationStatusRequest) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    this.assertLeadNotDeleted(quotation);
    if (dto.status === 'sent' || dto.status === 'draft') {
      throw new AppException(HttpStatus.CONFLICT, 'Use send to move a draft quotation to Sent', {
        code: ErrorCodes.CONFLICT,
      });
    }
    if (!canTransitionQuotation(quotation.status, dto.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'That status change is not allowed', {
        code: ErrorCodes.CONFLICT,
        detail: `Cannot move from ${quotation.status} to ${dto.status}.`,
      });
    }
    if (dto.status === 'lost' && !emptyToNull(dto.reason) && !quotation.lostReason) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Lost reason is required', {
        code: ErrorCodes.VALIDATION_ERROR,
      });
    }
    this.assertVersion(quotation.version, dto.version);
    const now = new Date();
    const stamp = timestampFieldForStatus(dto.status);
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          status: dto.status as QuotationStatus,
          ...(stamp ? { [stamp]: now } : {}),
          ...(dto.status === 'approved' ? { acceptedAt: now } : {}),
          ...(dto.status === 'lost'
            ? { rejectedAt: now, lostReason: emptyToNull(dto.reason) ?? quotation.lostReason }
            : {}),
          ...(dto.status === 'won' || dto.status === 'lost'
            ? { nextFollowUpAt: null, remindAt: null }
            : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      await this.timeline.record(
        {
          tenantId,
          leadId: quotation.leadId,
          actor,
          eventCode: 'system',
          subject: `Quotation ${QUOTATION_STATUS_LABELS[dto.status as QuotationStatusCode]}`,
          body: dto.reason?.trim() || quotation.quotationNumber,
          metadata: { quotationId: quotation.id, status: dto.status },
        },
        tx,
      );
      await this.audit.record(
        {
          tenantId,
          actor,
          action: TRACK_ACTION.statusChange,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: trackPayload(
            `Quotation ${quotation.quotationNumber} ${dto.status}`,
            {
              number: quotation.quotationNumber,
              from: quotation.status,
              to: dto.status,
            },
          ),
        },
        tx,
      );
      await this.pipeline.syncFromQuotation(tx, actor, {
        tenantId,
        leadId: quotation.leadId,
        quotationId: quotation.id,
        quotationNumber: quotation.quotationNumber,
        quotationStatus: dto.status,
        totalMinor: quotation.totalMinor,
      });
    });
    if (dto.status === 'won') {
      await this.billing.syncWonQuotation(actor, quotation.id);
      // Best-effort: a hiccup here must never roll back the Won status itself.
      await this.orders.ensureForWonQuotation(actor, quotation.id).catch(() => undefined);
    }
    return this.get(actor, quotation.id);
  }

  async scheduleFollowUp(actor: AuthUser, quotationId: string, dto: ScheduleQuotationFollowUpRequest) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    this.assertLeadNotDeleted(quotation);
    const logged = dto.logged === true;
    if (!dto.nextFollowUpAt && !dto.remindAt && !dto.expectedCloseOn && !logged && !dto.note) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'Set a reminder, expected close date, or log a follow-up', {
        code: ErrorCodes.VALIDATION_ERROR,
      });
    }
    if (isTerminalQuotation(quotation.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'A closed quotation cannot be followed up', {
        code: ErrorCodes.CONFLICT,
      });
    }
    if ((dto.nextFollowUpAt || logged) && isDraftQuotation(quotation.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'Send the quotation before scheduling a reminder', {
        code: ErrorCodes.CONFLICT,
      });
    }
    this.assertVersion(quotation.version, dto.version);
    const now = new Date();
    const timeZone = await this.tenantZone(tenantId);
    const schedule = defaultReminderSchedule({
      now,
      timeZone,
      validUntilOn: quotation.validUntilOn,
      expectedCloseOn: dto.expectedCloseOn ?? quotation.expectedCloseOn,
    });
    const nextFollowUpAt = dto.nextFollowUpAt
      ? new Date(dto.nextFollowUpAt)
      : logged
        ? schedule.nextFollowUpAt
        : quotation.nextFollowUpAt;
    const remindAt = dto.remindAt
      ? new Date(dto.remindAt)
      : dto.nextFollowUpAt || logged
        ? schedule.remindAt
        : quotation.remindAt;
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          ...(nextFollowUpAt ? { nextFollowUpAt } : {}),
          ...(remindAt ? { remindAt } : {}),
          ...(dto.expectedCloseOn
            ? { expectedCloseOn: dateFromYmd(dto.expectedCloseOn) }
            : !quotation.expectedCloseOn
              ? { expectedCloseOn: dateFromYmd(schedule.expectedCloseOn) }
              : {}),
          ...(logged ? { lastFollowedUpAt: now } : {}),
          ...(emptyToNull(dto.note) ? { followUpNote: emptyToNull(dto.note) } : {}),
          ...(logged && quotation.status === QuotationStatus.sent
            ? { status: QuotationStatus.follow_up, followUpAt: quotation.followUpAt ?? now }
            : {}),
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      await this.timeline.record(
        {
          tenantId,
          leadId: quotation.leadId,
          actor,
          eventCode: 'system',
          subject: logged ? 'Quotation follow-up logged' : 'Quotation reminder scheduled',
          body:
            emptyToNull(dto.note) ??
            `${quotation.quotationNumber} · close ${dto.expectedCloseOn ?? dateToYmd(quotation.expectedCloseOn) ?? schedule.expectedCloseOn}`,
          metadata: { quotationId: quotation.id, logged },
        },
        tx,
      );
      const movedToFollowUp = logged && quotation.status === QuotationStatus.sent;
      await this.audit.record(
        {
          tenantId,
          actor,
          action: movedToFollowUp ? TRACK_ACTION.statusChange : TRACK_ACTION.update,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: movedToFollowUp
            ? trackPayload(`${quotation.quotationNumber} follow-up`, {
                number: quotation.quotationNumber,
                from: quotation.status,
                to: QuotationStatus.follow_up,
              })
            : trackPayload(`Quotation ${quotation.quotationNumber} reminder updated`, {
                number: quotation.quotationNumber,
              }),
        },
        tx,
      );
    });
    return this.get(actor, quotation.id);
  }

  async remove(actor: AuthUser, quotationId: string) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    if (quotation.status === 'won') {
      this.requireManageWonPermission(actor);
    } else if (!isDraftQuotation(quotation.status)) {
      throw new AppException(HttpStatus.CONFLICT, 'Only a draft or Won quotation can be deleted', {
        code: ErrorCodes.CONFLICT,
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          deletedAt: new Date(),
          deletedBy: actor.userId,
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      await this.audit.record(
        {
          tenantId,
          actor,
          action: TRACK_ACTION.delete,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          before: trackPayload(`Quotation ${quotation.quotationNumber} deleted`, {
            number: quotation.quotationNumber,
            status: quotation.status,
          }),
        },
        tx,
      );
    });
    return { id: quotation.id, deleted: true };
  }

  /**
   * Undoes an accidental/incorrect Won (e.g. marked Won without the Admin's
   * knowledge) — Admin/Manager-only. Moves the quotation back to Approved (the
   * only status Won is ever reached from) and removes the invoice/order that
   * were auto-created on winning, so sales-achievement/billing reporting no
   * longer counts it. Refused if a payment has already been recorded against
   * that invoice — at that point it's a real transaction, not a mistake, and
   * needs a manual/financial correction instead of an automated revert.
   */
  async revertWon(actor: AuthUser, quotationId: string, dto: RevertWonRequest) {
    const tenantId = this.requireTenant(actor);
    const quotation = await this.requireQuotation(tenantId, quotationId);
    this.requireManageWonPermission(actor);
    if (quotation.status !== 'won') {
      throw new AppException(HttpStatus.CONFLICT, 'Only a Won quotation can be reverted', {
        code: ErrorCodes.CONFLICT,
      });
    }
    this.assertVersion(quotation.version, dto.version);

    const invoice = await this.prisma.billingInvoice.findFirst({
      where: { tenantId, quotationId, deletedAt: null },
      select: { id: true },
    });
    if (invoice) {
      const payment = await this.prisma.billingPayment.findFirst({
        where: { invoiceId: invoice.id, deletedAt: null },
        select: { id: true },
      });
      if (payment) {
        throw new AppException(
          HttpStatus.CONFLICT,
          "Cannot revert — a payment has already been recorded against this quotation's invoice",
          { code: ErrorCodes.CONFLICT, detail: 'Reverse or adjust the payment first, then try again.' },
        );
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          status: QuotationStatus.approved,
          wonAt: null,
          revision: { increment: 1 },
          revisions: [...this.revisionList(quotation.revisions), this.revisionSnapshot(quotation)] as unknown as Prisma.InputJsonValue,
          updatedBy: actor.userId,
          version: { increment: 1 },
        },
      });
      if (invoice) {
        await tx.billingInvoice.updateMany({
          where: { id: invoice.id },
          data: { deletedAt: now, deletedBy: actor.userId },
        });
      }
      await tx.order.updateMany({
        where: { tenantId, quotationId, deletedAt: null },
        data: { deletedAt: now, deletedBy: actor.userId },
      });
      await this.timeline.record(
        {
          tenantId,
          leadId: quotation.leadId,
          actor,
          eventCode: 'system',
          subject: `Quotation ${quotation.quotationNumber} reverted from Won`,
          body: dto.reason?.trim() || 'Reverted back to Approved; the auto-created invoice/order were removed.',
          metadata: { quotationId: quotation.id, status: 'approved' },
        },
        tx,
      );
      await this.audit.record(
        {
          tenantId,
          actor,
          action: TRACK_ACTION.statusChange,
          resourceType: TRACK_RESOURCE.quotation,
          resourceId: quotation.id,
          after: trackPayload(`Quotation ${quotation.quotationNumber} reverted from Won to Approved`, {
            number: quotation.quotationNumber,
            from: 'won',
            to: 'approved',
          }),
        },
        tx,
      );
      await this.pipeline.syncFromQuotation(tx, actor, {
        tenantId,
        leadId: quotation.leadId,
        quotationId: quotation.id,
        quotationNumber: quotation.quotationNumber,
        quotationStatus: 'approved',
        totalMinor: quotation.totalMinor,
      });
    });
    return this.get(actor, quotation.id);
  }

  /** Editing or deleting a Won quotation (e.g. a client-requested amount change) is an Admin/Manager-only override. */
  private requireManageWonPermission(actor: AuthUser) {
    if (!AccessPolicy.has(actor.permissions ?? [], PERMISSION.quotationManageWon)) {
      throw new AppException(HttpStatus.FORBIDDEN, 'Permission denied', {
        code: ErrorCodes.FORBIDDEN,
        detail: 'Only an Admin or Manager can edit or delete a Won quotation.',
      });
    }
  }

  async report(actor: AuthUser, query: QuotationReportQuery) {
    const tenantId = this.requireTenant(actor);
    const timeZone = await this.tenantZone(tenantId);
    const now = new Date();
    const where: Prisma.QuotationWhereInput = { tenantId, deletedAt: null };
    if (query.assignedToMembershipId) {
      where.assignedToMembershipId = query.assignedToMembershipId;
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
    }
    const rows = await this.prisma.quotation.findMany({
      where,
      include: { assignee: { include: { user: true } } },
      take: 5000,
    });
    return summarizeQuotations(
      rows.map((row) => {
        const expectedCloseOn = dateToYmd(row.expectedCloseOn);
        const bucket = reminderBucket({
          status: row.status,
          nextFollowUpAt: row.nextFollowUpAt,
          now,
          timeZone,
        });
        return {
          status: row.status,
          assignedToMembershipId: row.assignedToMembershipId,
          assigneeName: row.assignee?.user.fullName ?? null,
          totalMinor: Number(row.totalMinor),
          reminderOverdue: bucket === 'overdue',
          closingSoon: isClosingSoon({ status: row.status, expectedCloseOn, now, timeZone }),
          closingOverdue: isClosingOverdue({ status: row.status, expectedCloseOn, now, timeZone }),
          noFollowUp: bucket === 'no_follow_up',
          predictionBps: isPendingQuotation(row.status)
            ? predictQuotationClose(
                {
                  status: row.status,
                  nextFollowUpAt: row.nextFollowUpAt,
                  remindAt: row.remindAt,
                  expectedCloseOn: row.expectedCloseOn,
                  validUntilOn: row.validUntilOn,
                  lastFollowedUpAt: row.lastFollowedUpAt,
                  sentAt: row.sentAt,
                  createdAt: row.createdAt,
                },
                now,
                timeZone,
              ).probabilityBps
            : null,
        };
      }),
    );
  }

  async salesReport(actor: AuthUser, query: SalesReportQuery) {
    const tenantId = this.requireTenant(actor);
    const timeZone = await this.tenantZone(tenantId);
    const where: Prisma.QuotationWhereInput = {
      tenantId,
      deletedAt: null,
      status: { in: [QuotationStatus.won, QuotationStatus.lost] },
    };
    if (query.assignedToMembershipId) {
      where.assignedToMembershipId = query.assignedToMembershipId;
    }
    if (query.from || query.to) {
      const range = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
      where.OR = [{ wonAt: range }, { lostAt: range }];
    }
    const rows = await this.prisma.quotation.findMany({
      where,
      include: { assignee: { include: { user: { select: { fullName: true } } } } },
      take: 5000,
    });
    return summarizeSales(
      rows.map((row) => {
        const closedAt = row.status === 'won' ? row.wonAt : row.lostAt;
        return {
          status: row.status,
          assignedToMembershipId: row.assignedToMembershipId,
          assigneeName: row.assignee?.user.fullName ?? null,
          totalMinor: Number(row.totalMinor),
          month: closedAt && row.status === 'won' ? formatYmd(closedAt, timeZone).slice(0, 7) : null,
        };
      }),
    );
  }

  /** Delegates to BillingService; kept here (rather than imported directly by the
   * reporting module) since QuotationsService already holds a safe reference to it. */
  paymentsReport(actor: AuthUser, query: PaymentsReportQuery) {
    return this.billing.paymentsReport(actor, query);
  }

  private async hydrateItems(
    tenantId: string,
    items: QuotationItemInput[],
    settings: QuotationSettings,
  ): Promise<QuotationItemInput[]> {
    const requested = [...new Set(items.flatMap((item) => item.taxRateIds ?? []))];
    const rows = requested.length
      ? await this.prisma.taxRate.findMany({
          where: { tenantId, id: { in: requested }, deletedAt: null, isActive: true },
        })
      : [];
    const byId = new Map(rows.map((row) => [row.id, row.rateBps]));
    if (requested.some((id) => !byId.has(id))) {
      throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, 'Unknown or inactive tax', {
        code: ErrorCodes.VALIDATION_ERROR,
        errors: [{ field: 'taxRateIds', code: 'invalid', message: 'Choose taxes from General settings.' }],
      });
    }
    return items.map((item, index) => {
      const selected = item.taxRateIds ?? [];
      const taxBps = selected.length
        ? Math.min(10000, selected.reduce((sum, id) => sum + (byId.get(id) ?? 0), 0))
        : (item.taxBps ?? settings.defaultGstBps);
      const hasVendor = item.vendorPriceMinor != null && item.marginType != null;
      if (!hasVendor && item.unitPriceMinor == null) {
        throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, 'Line is missing a price', {
          code: ErrorCodes.VALIDATION_ERROR,
          errors: [
            {
              field: `items.${index}.unitPriceMinor`,
              code: 'required',
              message: 'Enter a unit price, or a purchase price with a margin.',
            },
          ],
        });
      }
      const price = resolveUnitPrice({
        unitPriceMinor: item.unitPriceMinor ?? null,
        vendorPriceMinor: item.vendorPriceMinor ?? null,
        marginType: item.marginType ?? null,
        marginValue: item.marginValue ?? null,
        roundStepMinor: settings.roundingStepMinor,
      });
      return {
        ...item,
        taxBps,
        taxRateIds: selected,
        unitPriceMinor: price.unitPriceMinor,
        ...(price.vendorPriceMinor != null ? { vendorPriceMinor: price.vendorPriceMinor } : {}),
        ...(price.marginType ? { marginType: price.marginType } : {}),
        marginValue: price.marginValue,
      };
    });
  }

  private resolveCharges(
    charges: QuotationChargeInput[] | undefined,
    defaultBps: number,
  ): ChargeAmountInput[] {
    return (charges ?? []).map((charge) => ({
      description: charge.description.trim(),
      amountMinor: charge.amountMinor,
      taxBps: charge.taxBps ?? defaultBps,
    }));
  }

  private itemsFromRows(rows: QuotationRow['items']): QuotationItemInput[] {
    return rows.map((row) => ({
      description: row.description,
      quantity: row.quantity,
      unitPriceMinor: Number(row.unitPriceMinor),
      taxBps: row.taxBps,
    }));
  }

  private revisionList(value: unknown): Array<Record<string, unknown>> {
    return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
  }

  private revisionSnapshot(quotation: QuotationRow): Record<string, unknown> {
    return {
      revision: quotation.revision,
      savedAt: new Date().toISOString(),
      status: quotation.status,
      subtotalMinor: Number(quotation.subtotalMinor),
      discountMinor: Number(quotation.discountMinor),
      taxMinor: Number(quotation.taxMinor),
      totalMinor: Number(quotation.totalMinor),
      charges: parseCharges(quotation.charges),
      gstInclusive: quotation.gstInclusive,
      items: quotation.items.map((row) => ({
        itemCode: row.itemCode,
        description: row.description,
        quantity: row.quantity,
        unitPriceMinor: Number(row.unitPriceMinor),
        taxBps: row.taxBps,
        vendorPriceMinor: row.vendorPriceMinor == null ? null : Number(row.vendorPriceMinor),
        marginType: row.marginType,
        marginValue: Number(row.marginValue),
        lineTotalMinor: Number(row.lineTotalMinor),
      })),
    };
  }

  private lineInputs(items: QuotationItemInput[]) {
    return items.map((item) => ({
      quantity: wholeQuantity(item.quantity),
      unitPriceMinor: item.unitPriceMinor ?? 0,
      taxBps: item.taxBps ?? 0,
    }));
  }

  private async writeItems(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      quotationId: string;
      actorUserId: string;
      items: QuotationItemInput[];
      lines: ReturnType<typeof computeQuotationTotals>['lines'];
    },
  ) {
    for (let index = 0; index < params.items.length; index += 1) {
      const item = params.items[index];
      const line = params.lines[index];
      if (!item || !line) {
        continue;
      }
      await tx.quotationItem.create({
        data: {
          tenantId: params.tenantId,
          quotationId: params.quotationId,
          description: item.description.trim(),
          quantity: wholeQuantity(item.quantity),
          unitPriceMinor: BigInt(item.unitPriceMinor ?? 0),
          discountMinor: BigInt(line.discountMinor),
          taxBps: item.taxBps ?? 0,
          taxRateIds: item.taxRateIds ?? [],
          vendorPriceMinor: item.vendorPriceMinor == null ? null : BigInt(item.vendorPriceMinor),
          marginType: item.marginType ?? null,
          marginValue: BigInt(item.marginValue ?? 0),
          itemCode: emptyToNull(item.itemCode),
          width: item.width ?? null,
          height: item.height ?? null,
          opening: item.opening ?? null,
          unit: emptyToNull(item.unit) ?? 'Nos',
          lineTotalMinor: BigInt(line.lineTotalMinor),
          sortOrder: index,
          createdBy: params.actorUserId,
          updatedBy: params.actorUserId,
          ...(item.productId ? { productId: item.productId } : {}),
        },
      });
    }
  }

  private async nextNumber(tx: Prisma.TransactionClient, tenantId: string): Promise<string> {
    const [row] = await tx.$queryRaw<Array<{ number: string }>>(
      Prisma.sql`SELECT app.next_document_number(${tenantId}::uuid, 'quotation') AS number`,
    );
    if (!row?.number) {
      throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, 'Could not allocate quotation number', {
        code: ErrorCodes.INTERNAL_ERROR,
      });
    }
    return row.number;
  }

  private async requireQuotation(tenantId: string, quotationId: string): Promise<QuotationRow> {
    const row = await this.prisma.quotation.findFirst({
      where: { id: quotationId, tenantId, deletedAt: null },
      include: quotationInclude,
    });
    if (!row) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Quotation not found', {
        code: ErrorCodes.NOT_FOUND,
      });
    }
    return row;
  }

  /** Quotations on a deleted lead are kept as read-only history. */
  private assertLeadNotDeleted(quotation: { lead?: { deletedAt?: Date | null } | null }) {
    if (quotation.lead?.deletedAt) {
      throw new AppException(HttpStatus.CONFLICT, 'Lead has been deleted', {
        code: ErrorCodes.CONFLICT,
        detail: 'Quotations on a deleted lead are read-only.',
      });
    }
  }

  private async requireLead(tenantId: string, leadId: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, tenantId, deletedAt: null },
      select: { id: true, ownerMembershipId: true, title: true, leadNumber: true },
    });
    if (!lead) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Lead not found', {
        code: ErrorCodes.NOT_FOUND,
      });
    }
    return lead;
  }

  private async requireActiveStaff(tenantId: string, membershipId: string) {
    const staff = await this.prisma.membership.findFirst({
      where: {
        id: membershipId,
        tenantId,
        deletedAt: null,
        status: MembershipStatus.active,
      },
    });
    if (!staff) {
      throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, 'Assigned staff is not active', {
        code: ErrorCodes.VALIDATION_ERROR,
      });
    }
  }

  private assertVersion(current: number, incoming?: number) {
    if (incoming != null && incoming !== current) {
      throw new AppException(HttpStatus.CONFLICT, 'Quotation was updated by someone else', {
        code: ErrorCodes.STALE_VERSION,
      });
    }
  }

  private bucketWhere(
    bucket: (typeof PENDING_QUOTATION_STATUSES)[number] | string,
    now: Date,
    timeZone: string,
  ): Prisma.QuotationWhereInput {
    const pending: Prisma.QuotationWhereInput = {
      status: { in: [...PENDING_QUOTATION_STATUSES] },
    };
    const nextDay = startOfNextZonedDay(now, timeZone);
    const today = formatYmd(now, timeZone);
    if (bucket === 'pending') {
      return pending;
    }
    if (bucket === 'overdue') {
      return { ...pending, nextFollowUpAt: { lt: now } };
    }
    if (bucket === 'today') {
      return { ...pending, nextFollowUpAt: { gte: now, lt: nextDay } };
    }
    if (bucket === 'upcoming') {
      return { ...pending, nextFollowUpAt: { gte: nextDay } };
    }
    if (bucket === 'no_follow_up') {
      return { ...pending, nextFollowUpAt: null };
    }
    if (bucket === 'closing_soon') {
      return {
        ...pending,
        expectedCloseOn: { gte: dateFromYmd(today), lte: dateFromYmd(addDaysYmd(today, 7)) },
      };
    }
    if (bucket === 'closing_overdue') {
      return { ...pending, expectedCloseOn: { lt: dateFromYmd(today) } };
    }
    return pending;
  }

  private async tenantZone(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { timezone: true },
    });
    return tenant?.timezone ?? 'Asia/Kolkata';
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

function dateFromYmd(ymd: string): Date {
  return new Date(`${ymd.slice(0, 10)}T00:00:00.000Z`);
}

function emptyToNull(value?: string | null): string | null {
  if (value == null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
