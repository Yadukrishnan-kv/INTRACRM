import { Injectable } from '@nestjs/common';
import { TenantStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { zonedLocalToUtc } from '../../tasks/domain/zoned-day';
import { parseAttendanceSettings } from '../domain/attendance-settings';
import { resolvePunchOutAt } from '../domain/attendance-types';

@Injectable()
export class AttendanceAutoPunchOutService {
  constructor(private readonly prisma: PrismaService) {}

  async tick(scope?: { tenantId?: string }): Promise<{ tenants: number; closed: number }> {
    const tenants = await this.prisma.tenant.findMany({
      where: {
        status: TenantStatus.active,
        deletedAt: null,
        ...(scope?.tenantId ? { id: scope.tenantId } : {}),
      },
      select: { id: true, timezone: true, settings: true },
    });
    let closed = 0;
    for (const tenant of tenants) {
      closed += await this.tickTenant(tenant.id, tenant.timezone, tenant.settings);
    }
    return { tenants: tenants.length, closed };
  }

  private async tickTenant(tenantId: string, timeZone: string, rawSettings: unknown): Promise<number> {
    const settings = parseAttendanceSettings(rawSettings);
    if (!settings.autoPunchOutEnabled) {
      return 0;
    }
    const now = new Date();
    const open = await this.prisma.attendanceSession.findMany({
      where: { tenantId, punchedOutAt: null, deletedAt: null },
      select: { id: true, workDate: true, punchedInAt: true },
    });
    let closed = 0;
    for (const session of open) {
      const ymd = session.workDate.toISOString().slice(0, 10);
      const cutoff = zonedLocalToUtc(ymd, settings.autoPunchOutHour, settings.autoPunchOutMinute, 0, timeZone);
      if (now < cutoff) {
        continue;
      }
      await this.prisma.attendanceSession.update({
        where: { id: session.id },
        data: {
          punchedOutAt: resolvePunchOutAt(session.punchedInAt, cutoff),
          autoPunchedOut: true,
          version: { increment: 1 },
        },
      });
      closed += 1;
    }
    return closed;
  }
}
