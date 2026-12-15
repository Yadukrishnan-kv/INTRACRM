import { wholeQuantity } from '../../../common/whole-quantity';
import { parseSpecs, type SpecRow } from '../domain/quotation-settings';
import { profitAfterDiscount } from '../domain/quotation-totals';
import { allowedNextStatuses } from '../domain/quotation-types';
import {
  ClosingPrediction,
  dateToYmd,
  isClosingOverdue,
  isClosingSoon,
  predictQuotationClose,
  reminderBucket,
} from '../domain/quotation-follow-up';

export type QuotationItemView = {
  id: string;
  productId: string | null;
  productName: string | null;
  description: string;
  quantity: number;
  unitPriceMinor: number;
  discountMinor: number;
  taxBps: number;
  taxRateIds: string[];
  itemCode: string | null;
  width: number | null;
  height: number | null;
  opening: string | null;
  unit: string;
  vendorPriceMinor: number | null;
  marginType: string | null;
  marginValue: number;
  lineTotalMinor: number;
  sortOrder: number;
};

export type QuotationChargeView = {
  description: string;
  amountMinor: number;
  taxBps: number;
};

export type QuotationRevisionView = {
  revision: number;
  savedAt: string;
  status: string;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
};

export type QuotationView = {
  id: string;
  quotationNumber: string;
  title: string | null;
  status: string;
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  validUntilOn: string | null;
  notes: string | null;
  terms: string | null;
  sentAt: string | null;
  followUpAt: string | null;
  customerDecidingAt: string | null;
  negotiationAt: string | null;
  approvedAt: string | null;
  wonAt: string | null;
  lostAt: string | null;
  lostReason: string | null;
  nextFollowUpAt: string | null;
  remindAt: string | null;
  expectedCloseOn: string | null;
  lastFollowedUpAt: string | null;
  followUpNote: string | null;
  reminderBucket: string | null;
  closingSoon: boolean;
  closingOverdue: boolean;
  closingPrediction: ClosingPrediction;
  assignedToMembershipId: string | null;
  assigneeName: string | null;
  leadId: string;
  leadNumber: string | null;
  leadTitle: string | null;
  customerName: string | null;
  customerPhone: string | null;
  leadLifecycleStatus: string | null;
  nextStatuses: string[];
  items: QuotationItemView[];
  charges: QuotationChargeView[];
  gstInclusive: boolean;
  specs: SpecRow[];
  /** Internal: margin on purchase-priced lines less the total discount. */
  profitMinor: number;
  revision: number;
  revisions: QuotationRevisionView[];
  version: number;
};

type QuotationMappedRow = {
  id: string;
  quotationNumber: string;
  title: string | null;
  status: string;
  currency: string;
  subtotalMinor: bigint;
  discountMinor: bigint;
  taxMinor: bigint;
  totalMinor: bigint;
  validUntilOn: Date | null;
  notes: string | null;
  terms: string | null;
  sentAt: Date | null;
  followUpAt: Date | null;
  customerDecidingAt: Date | null;
  negotiationAt: Date | null;
  approvedAt: Date | null;
  wonAt: Date | null;
  lostAt: Date | null;
  lostReason: string | null;
  nextFollowUpAt?: Date | null;
  remindAt?: Date | null;
  expectedCloseOn?: Date | null;
  lastFollowedUpAt?: Date | null;
  followUpNote?: string | null;
  assignedToMembershipId: string | null;
  charges?: unknown;
  gstInclusive?: boolean;
  specs?: unknown;
  revision?: number;
  revisions?: unknown;
  version: number;
  createdAt?: Date;
  leadId?: string;
  assignee?: { user: { fullName: string } } | null;
  lead?: {
    id: string;
    leadNumber: string;
    title: string | null;
    customerName: string | null;
    primaryPhone?: string | null;
    lifecycleStatus?: string;
  } | null;
  items?: Array<{
    id: string;
    productId: string | null;
    description: string;
    quantity: number;
    unitPriceMinor: bigint;
    discountMinor: bigint;
    taxBps: number;
    taxRateIds?: unknown;
    itemCode?: string | null;
    width?: number | null;
    height?: number | null;
    opening?: string | null;
    unit?: string;
    vendorPriceMinor?: bigint | null;
    marginType?: string | null;
    marginValue?: bigint;
    lineTotalMinor: bigint;
    sortOrder: number;
    deletedAt: Date | null;
    product?: { name: string } | null;
  }>;
};

export type QuotationViewContext = {
  now: Date;
  timeZone: string;
};

function money(value: bigint | number): number {
  return Number(value);
}

function asIdList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

export function parseCharges(value: unknown): QuotationChargeView[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((raw) => {
    const row = raw as Partial<QuotationChargeView> | null;
    if (!row || typeof row.description !== 'string') {
      return [];
    }
    return [
      {
        description: row.description,
        amountMinor: Math.max(0, Math.trunc(Number(row.amountMinor ?? 0))),
        taxBps: Math.max(0, Math.trunc(Number(row.taxBps ?? 0))),
      },
    ];
  });
}

function parseRevisions(value: unknown): QuotationRevisionView[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((raw) => {
    const row = raw as Partial<QuotationRevisionView> | null;
    if (!row || typeof row.revision !== 'number') {
      return [];
    }
    return [
      {
        revision: row.revision,
        savedAt: String(row.savedAt ?? ''),
        status: String(row.status ?? ''),
        subtotalMinor: Number(row.subtotalMinor ?? 0),
        discountMinor: Number(row.discountMinor ?? 0),
        taxMinor: Number(row.taxMinor ?? 0),
        totalMinor: Number(row.totalMinor ?? 0),
      },
    ];
  });
}

export function toQuotationView(
  row: QuotationMappedRow,
  ctx: QuotationViewContext = { now: new Date(), timeZone: 'Asia/Kolkata' },
): QuotationView {
  const items = (row.items ?? []).filter((item) => item.deletedAt == null);
  const expectedCloseOn = dateToYmd(row.expectedCloseOn ?? null);
  const followInput = {
    status: row.status,
    nextFollowUpAt: row.nextFollowUpAt ?? null,
    remindAt: row.remindAt ?? null,
    expectedCloseOn: row.expectedCloseOn ?? null,
    validUntilOn: row.validUntilOn,
    lastFollowedUpAt: row.lastFollowedUpAt ?? null,
    sentAt: row.sentAt,
    createdAt: row.createdAt ?? ctx.now,
  };
  return {
    id: row.id,
    quotationNumber: row.quotationNumber,
    title: row.title,
    status: row.status,
    currency: row.currency,
    subtotalMinor: money(row.subtotalMinor),
    discountMinor: money(row.discountMinor),
    taxMinor: money(row.taxMinor),
    totalMinor: money(row.totalMinor),
    validUntilOn: dateToYmd(row.validUntilOn),
    notes: row.notes,
    terms: row.terms,
    sentAt: row.sentAt?.toISOString() ?? null,
    followUpAt: row.followUpAt?.toISOString() ?? null,
    customerDecidingAt: row.customerDecidingAt?.toISOString() ?? null,
    negotiationAt: row.negotiationAt?.toISOString() ?? null,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    wonAt: row.wonAt?.toISOString() ?? null,
    lostAt: row.lostAt?.toISOString() ?? null,
    lostReason: row.lostReason,
    nextFollowUpAt: row.nextFollowUpAt?.toISOString() ?? null,
    remindAt: row.remindAt?.toISOString() ?? null,
    expectedCloseOn,
    lastFollowedUpAt: row.lastFollowedUpAt?.toISOString() ?? null,
    followUpNote: row.followUpNote ?? null,
    reminderBucket: reminderBucket({
      status: row.status,
      nextFollowUpAt: row.nextFollowUpAt ?? null,
      now: ctx.now,
      timeZone: ctx.timeZone,
    }),
    closingSoon: isClosingSoon({
      status: row.status,
      expectedCloseOn,
      now: ctx.now,
      timeZone: ctx.timeZone,
    }),
    closingOverdue: isClosingOverdue({
      status: row.status,
      expectedCloseOn,
      now: ctx.now,
      timeZone: ctx.timeZone,
    }),
    closingPrediction: predictQuotationClose(followInput, ctx.now, ctx.timeZone),
    assignedToMembershipId: row.assignedToMembershipId,
    assigneeName: row.assignee?.user.fullName ?? null,
    leadId: row.lead?.id ?? row.leadId ?? '',
    leadNumber: row.lead?.leadNumber ?? null,
    leadTitle: row.lead?.title ?? null,
    customerName: row.lead?.customerName ?? null,
    customerPhone: row.lead?.primaryPhone ?? null,
    leadLifecycleStatus: row.lead?.lifecycleStatus ?? null,
    nextStatuses: allowedNextStatuses(row.status),
    items: items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product?.name ?? null,
      description: item.description,
      quantity: wholeQuantity(item.quantity),
      unitPriceMinor: money(item.unitPriceMinor),
      discountMinor: money(item.discountMinor),
      taxBps: item.taxBps,
      taxRateIds: asIdList(item.taxRateIds),
      itemCode: item.itemCode ?? null,
      width: item.width ?? null,
      height: item.height ?? null,
      opening: item.opening ?? null,
      unit: item.unit ?? 'Nos',
      vendorPriceMinor: item.vendorPriceMinor == null ? null : money(item.vendorPriceMinor),
      marginType: item.marginType ?? null,
      marginValue: money(item.marginValue ?? 0),
      lineTotalMinor: money(item.lineTotalMinor),
      sortOrder: item.sortOrder,
    })),
    charges: parseCharges(row.charges),
    gstInclusive: row.gstInclusive ?? false,
    specs: parseSpecs(row.specs),
    profitMinor: profitAfterDiscount(
      items.map((item) => ({
        quantity: item.quantity,
        unitPriceMinor: money(item.unitPriceMinor),
        vendorPriceMinor: item.vendorPriceMinor == null ? null : money(item.vendorPriceMinor),
      })),
      money(row.discountMinor),
    ),
    revision: row.revision ?? 1,
    revisions: parseRevisions(row.revisions),
    version: row.version,
  };
}

/** Strips DP/vendor rate and internal profit margin for actors without quotation:view_margin. */
export function redactMargin(view: QuotationView): QuotationView {
  return {
    ...view,
    profitMinor: 0,
    items: view.items.map((item) => ({
      ...item,
      vendorPriceMinor: null,
      marginType: null,
      marginValue: 0,
    })),
  };
}
