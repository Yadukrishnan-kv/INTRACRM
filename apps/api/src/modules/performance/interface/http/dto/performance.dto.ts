import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { PERIOD_TYPES } from '../../../../targets/domain/target-period';

const YMD_RULE = /^\d{4}-\d{2}-\d{2}$/;

const BASIS_VALUES = ['sales', 'billing'] as const;

export class PerformanceBoardQuery {
  @ApiPropertyOptional({ enum: PERIOD_TYPES, default: 'monthly' })
  @IsOptional()
  @IsIn([...PERIOD_TYPES])
  periodType?: (typeof PERIOD_TYPES)[number];

  @ApiPropertyOptional({
    enum: BASIS_VALUES,
    default: 'sales',
    description:
      'sales = achieved at the moment a quotation is won; billing = achieved from bills actually generated.',
  })
  @IsOptional()
  @IsIn([...BASIS_VALUES])
  basis?: (typeof BASIS_VALUES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  periodStart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({
    description:
      'Inclusive start date, YYYY-MM-DD (tenant time zone). With `from`/`to` the board covers that custom range and periodType/periodStart are ignored.',
  })
  @IsOptional()
  @Matches(YMD_RULE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ description: 'Inclusive end date, YYYY-MM-DD (tenant time zone). Defaults to today.' })
  @IsOptional()
  @Matches(YMD_RULE, { message: 'to must be YYYY-MM-DD' })
  to?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class PerformanceReportQuery {
  @ApiPropertyOptional({ enum: PERIOD_TYPES, default: 'monthly' })
  @IsOptional()
  @IsIn([...PERIOD_TYPES])
  periodType?: (typeof PERIOD_TYPES)[number];

  @ApiPropertyOptional({ enum: BASIS_VALUES, default: 'sales' })
  @IsOptional()
  @IsIn([...BASIS_VALUES])
  basis?: (typeof BASIS_VALUES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  periodStart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional({
    description:
      'Inclusive start date, YYYY-MM-DD (tenant time zone). With `from`/`to` the board covers that custom range and periodType/periodStart are ignored.',
  })
  @IsOptional()
  @Matches(YMD_RULE, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({ description: 'Inclusive end date, YYYY-MM-DD (tenant time zone). Defaults to today.' })
  @IsOptional()
  @Matches(YMD_RULE, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}
