import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CursorPageQueryDto } from '../../../../../common/pagination/cursor-page';
import { ORDER_DELIVERY_FILTERS } from '../../../domain/order';

export class OrderListQuery extends CursorPageQueryDto {
  @ApiPropertyOptional({ enum: ORDER_DELIVERY_FILTERS, description: 'Filter by delivery state' })
  @IsOptional()
  @IsIn(ORDER_DELIVERY_FILTERS)
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedToMembershipId?: string;

  @ApiPropertyOptional({ description: 'Search by quotation number, invoice number, or customer name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ description: 'Filters by expectedDeliveryOn >= from' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Filters by expectedDeliveryOn < to' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class UpdateOrderRequest {
  @ApiPropertyOptional({ description: 'YYYY-MM-DD' })
  @IsOptional()
  @IsDateString()
  orderConfirmedOn?: string;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD, or null to clear' })
  @IsOptional()
  @IsDateString()
  advancePaymentReceivedOn?: string | null;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD, or null to clear' })
  @IsOptional()
  @IsDateString()
  expectedDeliveryOn?: string | null;

  @ApiPropertyOptional({ description: 'YYYY-MM-DD, or null to reopen a delivered order' })
  @IsOptional()
  @IsDateString()
  actualDeliveryOn?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedToMembershipId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ description: 'Optimistic-concurrency guard; omit to skip the check' })
  @IsOptional()
  @Type(() => Number)
  version?: number;
}
