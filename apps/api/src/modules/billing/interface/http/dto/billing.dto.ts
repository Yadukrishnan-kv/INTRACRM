import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CursorPageQueryDto } from '../../../../../common/pagination/cursor-page';
import { BILLING_WEBHOOK_EVENTS } from '../../../domain/billing';

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'card', 'other'] as const;

export class RecordPaymentRequest {
  @ApiProperty({ description: 'Amount paid, in minor currency units (paise)' })
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  amountMinor!: number;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'paidOn must be YYYY-MM-DD' })
  paidOn!: string;

  @ApiPropertyOptional({ description: 'Reference such as a cheque number or UPI transaction ID' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class UpdatePaymentRequest {
  @ApiProperty({ description: 'Amount paid, in minor currency units (paise)' })
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  amountMinor!: number;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: string;

  @ApiProperty({ description: 'YYYY-MM-DD' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'paidOn must be YYYY-MM-DD' })
  paidOn!: string;

  @ApiPropertyOptional({ description: 'Reference such as a cheque number or UPI transaction ID' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;

  @ApiPropertyOptional({ description: 'Optimistic-concurrency guard; omit to skip the check' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  version?: number;
}

export class InvoiceListQuery extends CursorPageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentStatus?: string;

  @ApiPropertyOptional({ description: 'Search by invoice number, quotation number, or customer name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}

export class PaymentsReportQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class PaymentListQuery extends CursorPageQueryDto {
  @ApiPropertyOptional({ description: 'Search by invoice number, quotation number, or customer name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class BillingWebhookCustomer {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  externalId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneE164?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
}

export class BillingWebhookInvoice {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  externalId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  invoiceNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  totalMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  balanceMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;
}

export class BillingWebhookPayment {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  invoiceExternalId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(160)
  paymentExternalId!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  amountMinor!: number;

  @ApiProperty()
  @IsString()
  @MaxLength(3)
  currency!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(10)
  paidOn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  method?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;
}

export class BillingWebhookRequest {
  @ApiProperty({ enum: BILLING_WEBHOOK_EVENTS })
  @IsIn([...BILLING_WEBHOOK_EVENTS])
  event!: (typeof BILLING_WEBHOOK_EVENTS)[number];

  @ApiProperty()
  @IsUUID()
  tenantId!: string;

  @ApiPropertyOptional({ type: BillingWebhookCustomer })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingWebhookCustomer)
  customer?: BillingWebhookCustomer;

  @ApiPropertyOptional({ type: BillingWebhookInvoice })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingWebhookInvoice)
  invoice?: BillingWebhookInvoice;

  @ApiPropertyOptional({ type: BillingWebhookPayment })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingWebhookPayment)
  payment?: BillingWebhookPayment;
}
