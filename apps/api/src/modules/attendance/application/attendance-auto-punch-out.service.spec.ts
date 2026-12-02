import { createPrismaMock } from '../../../testing/prisma-mock';
import { AttendanceAutoPunchOutService } from './attendance-auto-punch-out.service';

const TZ = 'UTC';

function tenantRow(settings: Record<string, unknown> = {}) {
  return { id: 'tenant-1', timezone: TZ, settings: { attendance: settings } };
}

function sessionRow(input: { id: string; workDate: string; punchedInAt: string }) {
  return {
    id: input.id,
    workDate: new Date(`${input.workDate}T00:00:00.000Z`),
    punchedInAt: new Date(input.punchedInAt),
  };
}

describe('AttendanceAutoPunchOutService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('leaves a same-day session open before the configured cutoff', async () => {
    jest.setSystemTime(new Date('2026-06-15T19:00:00.000Z'));
    const prisma = createPrismaMock();
    (prisma.tenant.findMany as jest.Mock).mockResolvedValue([tenantRow({ autoPunchOutHour: 20, autoPunchOutMinute: 0 })]);
    (prisma.attendanceSession.findMany as jest.Mock).mockResolvedValue([
      sessionRow({ id: 's1', workDate: '2026-06-15', punchedInAt: '2026-06-15T09:00:00.000Z' }),
    ]);
    const service = new AttendanceAutoPunchOutService(prisma as never);

    const result = await service.tick();

    expect(result).toEqual({ tenants: 1, closed: 0 });
    expect(prisma.attendanceSession.update).not.toHaveBeenCalled();
  });

  it('closes a same-day session once the cutoff has passed', async () => {
    jest.setSystemTime(new Date('2026-06-15T20:05:00.000Z'));
    const prisma = createPrismaMock();
    (prisma.tenant.findMany as jest.Mock).mockResolvedValue([tenantRow({ autoPunchOutHour: 20, autoPunchOutMinute: 0 })]);
    (prisma.attendanceSession.findMany as jest.Mock).mockResolvedValue([
      sessionRow({ id: 's1', workDate: '2026-06-15', punchedInAt: '2026-06-15T09:00:00.000Z' }),
    ]);
    const service = new AttendanceAutoPunchOutService(prisma as never);

    const result = await service.tick();

    expect(result).toEqual({ tenants: 1, closed: 1 });
    expect(prisma.attendanceSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's1' },
        data: expect.objectContaining({
          autoPunchedOut: true,
          punchedOutAt: new Date('2026-06-15T20:00:00.000Z'),
        }),
      }),
    );
  });

  it('closes a stale session left open from a previous day', async () => {
    jest.setSystemTime(new Date('2026-06-16T08:00:00.000Z'));
    const prisma = createPrismaMock();
    (prisma.tenant.findMany as jest.Mock).mockResolvedValue([tenantRow({ autoPunchOutHour: 20, autoPunchOutMinute: 0 })]);
    (prisma.attendanceSession.findMany as jest.Mock).mockResolvedValue([
      sessionRow({ id: 's1', workDate: '2026-06-15', punchedInAt: '2026-06-15T09:00:00.000Z' }),
    ]);
    const service = new AttendanceAutoPunchOutService(prisma as never);

    const result = await service.tick();

    expect(result).toEqual({ tenants: 1, closed: 1 });
    expect(prisma.attendanceSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's1' },
        data: expect.objectContaining({ autoPunchedOut: true, punchedOutAt: new Date('2026-06-15T20:00:00.000Z') }),
      }),
    );
  });

  it('does nothing when auto punch-out is disabled for the tenant', async () => {
    jest.setSystemTime(new Date('2026-06-16T08:00:00.000Z'));
    const prisma = createPrismaMock();
    (prisma.tenant.findMany as jest.Mock).mockResolvedValue([
      tenantRow({ autoPunchOutEnabled: false, autoPunchOutHour: 20, autoPunchOutMinute: 0 }),
    ]);
    (prisma.attendanceSession.findMany as jest.Mock).mockResolvedValue([
      sessionRow({ id: 's1', workDate: '2026-06-15', punchedInAt: '2026-06-15T09:00:00.000Z' }),
    ]);
    const service = new AttendanceAutoPunchOutService(prisma as never);

    const result = await service.tick();

    expect(result).toEqual({ tenants: 1, closed: 0 });
    expect(prisma.attendanceSession.findMany).not.toHaveBeenCalled();
    expect(prisma.attendanceSession.update).not.toHaveBeenCalled();
  });
});
