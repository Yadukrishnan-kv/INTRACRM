import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PageViewRequest {
  @ApiProperty({ description: 'Route path the user navigated to, e.g. /leads/123' })
  @IsString()
  @MaxLength(500)
  path!: string;

  @ApiPropertyOptional({ description: 'Menu/page label shown in the sidebar, if known' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;
}
