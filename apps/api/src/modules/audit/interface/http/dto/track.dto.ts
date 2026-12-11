import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { CursorPageQueryDto } from '../../../../../common/pagination/cursor-page';
import { TRACK_ACTIONS, TRACK_RESOURCES } from '../../../domain/track-events';

export class TrackListQuery extends CursorPageQueryDto {
  @ApiPropertyOptional({ enum: TRACK_ACTIONS })
  @IsOptional()
  @IsIn([...TRACK_ACTIONS])
  action?: (typeof TRACK_ACTIONS)[number];

  @ApiPropertyOptional({ enum: TRACK_RESOURCES })
  @IsOptional()
  @IsIn([...TRACK_RESOURCES])
  resourceType?: (typeof TRACK_RESOURCES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class TrackReportQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ enum: TRACK_ACTIONS })
  @IsOptional()
  @IsIn([...TRACK_ACTIONS])
  action?: (typeof TRACK_ACTIONS)[number];

  @ApiPropertyOptional({ enum: TRACK_RESOURCES })
  @IsOptional()
  @IsIn([...TRACK_RESOURCES])
  resourceType?: (typeof TRACK_RESOURCES)[number];
}

export class BulkDeleteTracksRequest {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  ids!: string[];
}
