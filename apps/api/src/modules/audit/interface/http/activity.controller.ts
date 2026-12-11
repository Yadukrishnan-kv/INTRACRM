import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../../../common/auth/current-user.decorator';
import { AuditWriter, trackPayload } from '../../application/audit.writer';
import { TRACK_ACTION, TRACK_RESOURCE } from '../../domain/track-events';
import { PageViewRequest } from './dto/activity.dto';

/** Fired by the frontend on every route change; every authenticated user may log their
 * own navigation, independent of who may later read it back via PERMISSION.auditRead. */
@ApiTags('activity')
@ApiBearerAuth()
@Controller('activity')
export class ActivityController {
  constructor(private readonly audit: AuditWriter) {}

  @Post('page-view')
  @HttpCode(204)
  async pageView(@CurrentUser() actor: AuthUser, @Body() dto: PageViewRequest): Promise<void> {
    if (!actor.tenantId) {
      return;
    }
    await this.audit
      .record({
        tenantId: actor.tenantId,
        actor,
        action: TRACK_ACTION.view,
        resourceType: TRACK_RESOURCE.page,
        resourceId: actor.userId,
        after: trackPayload(dto.label ?? dto.path, { path: dto.path }),
      })
      .catch(() => undefined);
  }
}
