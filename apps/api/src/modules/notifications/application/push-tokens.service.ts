import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../../../common/auth/current-user.decorator';
import { AppException } from '../../../common/exceptions/app.exception';
import { ErrorCodes } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditWriter, trackPayload } from '../../audit/application/audit.writer';
import { TRACK_ACTION, TRACK_RESOURCE } from '../../audit/domain/track-events';
import { PushPlatform } from '../domain/notification-events';

@Injectable()
export class PushTokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriter,
  ) {}

  async register(
    actor: AuthUser,
    dto: { deviceId: string; platform: PushPlatform; token: string },
  ) {
    const now = new Date();
    await this.prisma.devicePushToken.updateMany({
      where: {
        token: dto.token,
        revokedAt: null,
        NOT: {
          AND: [{ userId: actor.userId }, { deviceId: dto.deviceId }],
        },
      },
      data: { revokedAt: now },
    });
    const existing = await this.prisma.devicePushToken.findFirst({
      where: { userId: actor.userId, deviceId: dto.deviceId, revokedAt: null },
    });
    const row = existing
      ? await this.prisma.devicePushToken.update({
          where: { id: existing.id },
          data: {
            tenantId: actor.tenantId ?? existing.tenantId,
            platform: dto.platform,
            token: dto.token,
            lastSeenAt: now,
          },
        })
      : await this.prisma.devicePushToken.create({
          data: {
            userId: actor.userId,
            tenantId: actor.tenantId ?? null,
            deviceId: dto.deviceId,
            platform: dto.platform,
            token: dto.token,
            lastSeenAt: now,
          },
        });
    if (actor.tenantId) {
      await this.audit.record({
        tenantId: actor.tenantId,
        actor,
        action: TRACK_ACTION.create,
        resourceType: TRACK_RESOURCE.notification,
        resourceId: row.id,
        after: trackPayload('Push device registered', { deviceId: row.deviceId, platform: row.platform }),
      });
    }
    return this.toView(row);
  }

  async revokeDevice(actor: AuthUser, deviceId: string) {
    const row = await this.prisma.devicePushToken.findFirst({
      where: { userId: actor.userId, deviceId, revokedAt: null },
    });
    if (!row) {
      throw new AppException(HttpStatus.NOT_FOUND, 'Device token not found', {
        code: ErrorCodes.NOT_FOUND,
      });
    }
    await this.prisma.devicePushToken.update({
      where: { id: row.id },
      data: { revokedAt: new Date() },
    });
    if (actor.tenantId) {
      await this.audit.record({
        tenantId: actor.tenantId,
        actor,
        action: TRACK_ACTION.delete,
        resourceType: TRACK_RESOURCE.notification,
        resourceId: row.id,
        before: trackPayload('Push device unregistered', { deviceId: row.deviceId, platform: row.platform }),
      });
    }
    return { revoked: true as const };
  }

  async revokeAllForUser(userId: string) {
    await this.prisma.devicePushToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private toView(row: {
    id: string;
    deviceId: string;
    platform: string;
    lastSeenAt: Date;
  }) {
    return {
      id: row.id,
      deviceId: row.deviceId,
      platform: row.platform,
      lastSeenAt: row.lastSeenAt.toISOString(),
    };
  }
}
