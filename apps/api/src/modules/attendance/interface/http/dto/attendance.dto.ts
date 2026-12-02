import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class AttendanceGeoPointRequest {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracyMeters?: number;
}

export class PunchAttendanceRequest {
  @ApiProperty({ type: AttendanceGeoPointRequest })
  @ValidateNested()
  @Type(() => AttendanceGeoPointRequest)
  location!: AttendanceGeoPointRequest;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class AttendanceDayQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  membershipId?: string;
}

export class UpdateAttendanceSettingsRequest {
  @ApiPropertyOptional({ description: 'Turn automatic punch-out on or off for this tenant' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'Hour (0-23, tenant-local time) everyone still punched in gets auto punched-out' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(23)
  autoPunchOutHour?: number;

  @ApiPropertyOptional({ description: 'Minute (0-59) of the auto punch-out hour' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(59)
  autoPunchOutMinute?: number;
}
