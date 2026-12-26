import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  BlockerDependencyType,
  BlockerPauseCategory,
  BlockerStatus,
  NotificationChannel,
  NotificationStatus,
  PolicyCategory,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { PolicyService } from '../../policy/services/policy.service';
import { CANONICAL_POLICY_FALLBACKS, BlockerSlaConfig } from '../../policy/policy.constants';
import {
  OperatingHoursCalculator,
  OperatingHoursPolicyConfig,
  PauseInterval,
  SlaClockModeLike,
} from './operating-hours.calculator';
import {
  AddBlockerDependencyDto,
  PauseBlockerDto,
  ResumeBlockerDto,
  UpdateBlockerDependencyDto,
} from '../dto/blocker-dependency-pause.dto';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import {
  canViewerAccessBlocker,
  filterBlockersByVisibilityScope,
} from '../utils/blocker-visibility.util';

export const TERMINAL_OR_DONE_BLOCKER_STATUSES: readonly BlockerStatus[] = [
  BlockerStatus.RESOLVED,
  BlockerStatus.CLOSED,
  BlockerStatus.ACCEPTED_RISK,
];

export const PAUSABLE_BLOCKER_STATUSES: readonly BlockerStatus[] = [
  BlockerStatus.OPEN,
  BlockerStatus.ACKNOWLEDGED,
  BlockerStatus.IN_PROGRESS,
];

export const BLOCKER_PAUSE_CATEGORY_LABELS: Record<BlockerPauseCategory, string> = {
  EXTERNAL_DEPENDENCY: 'Menunggu Pihak Eksternal',
  DEPENDENCY_WAIT: 'Menunggu Blocker Lain',
  INTERNAL_JUSTIFIED: 'Kondisi Internal',
};

export const TICKET_PAUSED_ACTION_PREFIX = '[TICKET_PAUSED]';
export const TICKET_RESUMED_ACTION_PREFIX = '[TICKET_RESUMED]';
export const SLA_MODE_CHANGED_ACTION_PREFIX = '[SLA_MODE_CHANGED]';

const MAX_INTERNAL_PAUSE_DAYS = 14;
const MIN_INTERNAL_PAUSE_REASON_LEN = 20;
const MIN_INTERNAL_EVIDENCE_LEN = 10;

export interface AdaptiveSlaMetrics {
  slaClockMode: SlaClockModeLike;
  isOutsideOperatingHours: boolean;
  nextOperatingWindowStart: string | null;
  operatingHoursLabel: string;
  isPaused: boolean;
  isBreached: boolean;
  isPauseOverdue: boolean;
  totalPausedSeconds: number;
  totalPausedMinutes: number;
  activeElapsedSeconds: number;
  activeElapsedMinutes: number;
  activeElapsedHours: number;
  totalElapsedHours: number;
  hoursRemaining: number | null;
  effectiveTargetResolutionAt: string | null;
}

export interface AdaptiveSlaOperatingContext {
  calculator: OperatingHoursCalculator;
  holidays: Set<string>;
  policy: OperatingHoursPolicyConfig;
  pauseLogs?: PauseInterval[];
}

export function formatShortBlockerCode(id?: string | null): string {
  return `#BLK-${String(id || '').slice(0, 6).toUpperCase()}`;
}

export function extractBalancedBracketPrefix(
  text: string,
): { title: string; body: string } | null {
  if (!text.startsWith('[')) {
    return null;
  }
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        const title = text.slice(1, i).trim();
        const body = text.slice(i + 1).trim();
        return title ? { title, body } : null;
      }
    }
  }
  // Fallback bila tanda kurung tidak seimbang (mis. user mengetik '[' tanpa penutup)
  const fallback = text.match(/^\[(.+?)\]\s*(.*)$/s);
  if (fallback && fallback[1]?.trim()) {
    return {
      title: fallback[1].trim(),
      body: fallback[2].trim(),
    };
  }
  return null;
}

export function extractBlockerTitle(
  rawDescription?: string | null,
  fallbackId?: string | null,
): string {
  const raw = String(rawDescription || '').trim();
  if (raw) {
    const withoutExp = raw.replace(/\s*\(Ekspektasi:\s*[^)]*\)\s*$/i, '').trim();
    const parsed = extractBalancedBracketPrefix(withoutExp);
    if (parsed && parsed.title) {
      return parsed.title;
    }
    return withoutExp.length > 80 ? `${withoutExp.slice(0, 77)}...` : withoutExp;
  }
  return formatShortBlockerCode(fallbackId);
}

const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatWibDateTime(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mon = ID_MONTHS_SHORT[wib.getUTCMonth()];
  const yyyy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${dd} ${mon} ${yyyy}, ${hh}:${mm} WIB`;
}

export function formatPauseDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  if (safe < 60) return '< 1 menit';
  const totalMinutes = Math.round(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} menit`;
  if (mins === 0) return `${hours} jam`;
  return `${hours}j ${mins}m`;
}

/**
 * Menghitung metrik SLA adaptif secara deterministik dan matematis:
 * - Selama dijeda (PAUSED): jam SLA dibekukan (isBreached = false),
 *   totalPausedSeconds mencakup sesi jeda yang sedang berjalan,
 *   dan isPauseOverdue = true bila melewati estimasi lanjut (pauseExpectedResumeAt).
 * - Saat aktif berjalan: activeElapsed = totalElapsed - totalPausedSeconds,
 *   dan isBreached dihitung terhadap targetResolutionAt yang sudah disesuaikan durasi jeda.
 */
export function computeAdaptiveSlaMetrics(
  ticket: {
    status?: BlockerStatus | string;
    slaClockMode?: SlaClockModeLike | string | null;
    raisedAt: Date | string;
    targetResolutionAt?: Date | string | null;
    isPaused?: boolean;
    pausedAt?: Date | string | null;
    pauseExpectedResumeAt?: Date | string | null;
    totalPausedSeconds?: number | null;
    pauseLogs?: PauseInterval[];
  },
  now: Date,
  operatingContext?: AdaptiveSlaOperatingContext,
): AdaptiveSlaMetrics {
  const slaClockMode: SlaClockModeLike =
    ticket.slaClockMode === 'EMERGENCY_24_7' ? 'EMERGENCY_24_7' : 'BUSINESS_HOURS';
  const raisedAtDate = new Date(ticket.raisedAt);
  const raisedAtMs = raisedAtDate.getTime();
  const nowMs = now.getTime();
  const isPaused = Boolean(ticket.isPaused || ticket.status === BlockerStatus.PAUSED);
  const pausedAtMs = ticket.pausedAt ? new Date(ticket.pausedAt).getTime() : null;
  const expectedResumeMs = ticket.pauseExpectedResumeAt
    ? new Date(ticket.pauseExpectedResumeAt).getTime()
    : null;
  const targetMs = ticket.targetResolutionAt
    ? new Date(ticket.targetResolutionAt).getTime()
    : null;

  const operatingHoursLabel = operatingContext
    ? `${operatingContext.policy.operatingHoursStart}–${operatingContext.policy.operatingHoursEnd} WIB`
    : '09:00–17:00 WIB';
  const isOutsideOperatingHours =
    operatingContext && slaClockMode === 'BUSINESS_HOURS'
      ? !operatingContext.calculator.isWithinOperatingHours(
          now,
          operatingContext.holidays,
          operatingContext.policy,
        )
      : false;
  const nextOperatingWindowStart =
    isOutsideOperatingHours && operatingContext
      ? operatingContext.calculator
          .getNextOperatingWindowStart(now, operatingContext.holidays, operatingContext.policy)
          .toISOString()
      : null;

  const currentPauseSessionSeconds =
    isPaused && pausedAtMs ? Math.max(0, Math.round((nowMs - pausedAtMs) / 1000)) : 0;
  const totalPausedSeconds =
    Math.max(0, Number(ticket.totalPausedSeconds || 0)) + currentPauseSessionSeconds;
  const totalPausedMinutes = Math.round(totalPausedSeconds / 60);

  const totalElapsedSeconds = Math.max(0, Math.round((nowMs - raisedAtMs) / 1000));
  let activeElapsedSeconds = Math.max(0, totalElapsedSeconds - totalPausedSeconds);

  if (operatingContext) {
    const logs: PauseInterval[] = [
      ...(operatingContext.pauseLogs || ticket.pauseLogs || []),
    ];
    if (isPaused && ticket.pausedAt && !logs.some((l) => !l.resumedAt)) {
      logs.push({ pausedAt: ticket.pausedAt, resumedAt: now });
    }
    activeElapsedSeconds = operatingContext.calculator.calculateActiveElapsedSeconds(
      raisedAtDate,
      now,
      slaClockMode,
      logs,
      operatingContext.holidays,
      operatingContext.policy,
    );
  }

  const activeElapsedMinutes = Math.round(activeElapsedSeconds / 60);
  const activeElapsedHours = Math.max(0, Math.round(activeElapsedSeconds / 3600));
  const totalElapsedHours = Math.max(0, Math.round(totalElapsedSeconds / 3600));

  if (isPaused) {
    const frozenRefMs = pausedAtMs ?? nowMs;
    let projectedTargetMs =
      targetMs !== null ? targetMs + currentPauseSessionSeconds * 1000 : null;
    if (operatingContext && slaClockMode === 'BUSINESS_HOURS' && targetMs !== null) {
      const frozenDate = new Date(frozenRefMs);
      const targetDate = new Date(targetMs);
      const remMins =
        targetMs > frozenRefMs
          ? Math.round(
              operatingContext.calculator.calculateActiveElapsedSeconds(
                frozenDate,
                targetDate,
                'BUSINESS_HOURS',
                [],
                operatingContext.holidays,
                operatingContext.policy,
              ) / 60,
            )
          : 0;
      projectedTargetMs =
        remMins > 0
          ? operatingContext.calculator
              .calculateTargetTime(
                now,
                remMins,
                'BUSINESS_HOURS',
                operatingContext.holidays,
                operatingContext.policy,
              )
              .getTime()
          : targetMs + currentPauseSessionSeconds * 1000;
    }

    const hoursRemaining =
      targetMs !== null
        ? operatingContext && slaClockMode === 'BUSINESS_HOURS'
          ? Math.round(
              operatingContext.calculator.calculateRemainingWorkingMinutes(
                new Date(frozenRefMs),
                new Date(targetMs),
                'BUSINESS_HOURS',
                operatingContext.holidays,
                operatingContext.policy,
              ) / 60,
            )
          : Math.round((targetMs - frozenRefMs) / (1000 * 3600))
        : null;

    return {
      slaClockMode,
      isOutsideOperatingHours,
      nextOperatingWindowStart,
      operatingHoursLabel,
      isPaused: true,
      isBreached: false,
      isPauseOverdue: expectedResumeMs !== null ? nowMs > expectedResumeMs : false,
      totalPausedSeconds,
      totalPausedMinutes,
      activeElapsedSeconds,
      activeElapsedMinutes,
      activeElapsedHours,
      totalElapsedHours,
      hoursRemaining,
      effectiveTargetResolutionAt:
        projectedTargetMs !== null ? new Date(projectedTargetMs).toISOString() : null,
    };
  }

  const isDoneStatus = Boolean(
    ticket.status && TERMINAL_OR_DONE_BLOCKER_STATUSES.includes(ticket.status as BlockerStatus),
  );
  const isBreached = !isDoneStatus && targetMs !== null ? nowMs > targetMs : false;
  const hoursRemaining =
    !isDoneStatus && targetMs !== null
      ? operatingContext && slaClockMode === 'BUSINESS_HOURS'
        ? Math.round(
            operatingContext.calculator.calculateRemainingWorkingMinutes(
              now,
              new Date(targetMs),
              'BUSINESS_HOURS',
              operatingContext.holidays,
              operatingContext.policy,
            ) / 60,
          )
        : Math.round((targetMs - nowMs) / (1000 * 3600))
      : null;

  return {
    slaClockMode,
    isOutsideOperatingHours,
    nextOperatingWindowStart,
    operatingHoursLabel,
    isPaused: false,
    isBreached,
    isPauseOverdue: false,
    totalPausedSeconds,
    totalPausedMinutes,
    activeElapsedSeconds,
    activeElapsedMinutes,
    activeElapsedHours,
    totalElapsedHours,
    hoursRemaining,
    effectiveTargetResolutionAt: targetMs !== null ? new Date(targetMs).toISOString() : null,
  };
}

/**
 * Deteksi siklus graf (BFS) untuk relasi BLOCKS agar tidak mungkin terjadi deadlock
 * (mis. A menunggu B, B menunggu C, C menunggu A).
 */
export async function assertNoBlockerDependencyCycle(
  prisma: any,
  blockerId: string,
  dependsOnBlockerId: string,
): Promise<void> {
  if (blockerId === dependsOnBlockerId) {
    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Tiket kendala tidak dapat menunggu dirinya sendiri.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  if (!prisma?.blockerDependency?.findMany) {
    return;
  }

  const allBlockingEdges: Array<{ blockerId: string; dependsOnBlockerId: string }> =
    await prisma.blockerDependency.findMany({
      where: { relationType: BlockerDependencyType.BLOCKS },
      select: { blockerId: true, dependsOnBlockerId: true },
    });

  const adjacency = new Map<string, string[]>();
  for (const edge of allBlockingEdges || []) {
    const list = adjacency.get(edge.blockerId) || [];
    list.push(edge.dependsOnBlockerId);
    adjacency.set(edge.blockerId, list);
  }

  // Telusuri dari dependsOnBlockerId; jika bisa mencapai blockerId berarti terbentuk siklus!
  const visited = new Set<string>();
  const queue: Array<{ nodeId: string; path: string[] }> = [
    { nodeId: dependsOnBlockerId, path: [blockerId, dependsOnBlockerId] },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);

    const neighbors = adjacency.get(current.nodeId) || [];
    for (const nextId of neighbors) {
      if (nextId === blockerId) {
        const cycleIds = [...current.path, blockerId];
        const titleById = new Map<string, string>();
        if (prisma?.blockerTicket?.findMany) {
          const uniqueIds = Array.from(new Set(cycleIds));
          const rows =
            (await prisma.blockerTicket.findMany({
              where: { id: { in: uniqueIds } },
              select: { id: true, description: true },
            })) || [];
          for (const row of rows) {
            titleById.set(row.id, extractBlockerTitle(row.description, row.id));
          }
        }
        const getLabel = (id: string) => titleById.get(id) || formatShortBlockerCode(id);

        const message =
          current.path.length === 2
            ? `Tidak bisa ditautkan sebagai "Menunggu kendala tersebut selesai dulu" karena kedua kendala ini akan saling menunggu: "${getLabel(dependsOnBlockerId)}" sudah menunggu "${getLabel(blockerId)}". Jika hanya ingin menandai bahwa keduanya berhubungan, pilih "Sekadar berkaitan".`
            : `Tidak bisa ditautkan sebagai "Menunggu kendala tersebut selesai dulu" karena membentuk rantai saling menunggu: ${cycleIds.map((id) => `"${getLabel(id)}"`).join(' → ')}. Jika hanya berhubungan, pilih "Sekadar berkaitan".`;

        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!visited.has(nextId)) {
        queue.push({ nodeId: nextId, path: [...current.path, nextId] });
      }
    }
  }
}

@Injectable()
export class BlockerDependencySlaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    @Optional() private readonly operatingHoursCalculator?: OperatingHoursCalculator,
    @Optional() private readonly policyService?: PolicyService,
  ) {}

  async listCandidateBlockersForLinking(
    excludeBlockerId?: string,
    viewerUserId?: string,
  ) {
    if (!(this.prisma as any).blockerTicket?.findMany) return [];
    const rows = await (this.prisma as any).blockerTicket.findMany({
      where: {
        status: {
          in: [
            BlockerStatus.OPEN,
            BlockerStatus.ACKNOWLEDGED,
            BlockerStatus.IN_PROGRESS,
            BlockerStatus.PAUSED,
          ],
        },
        ...(excludeBlockerId ? { id: { not: excludeBlockerId } } : {}),
      },
      select: {
        id: true,
        description: true,
        type: true,
        severity: true,
        status: true,
        projectCodeReference: true,
        waitingForFunction: true,
        raisedByUserId: true,
        assignedOwnerId: true,
        assignedOwner: { select: { id: true, fullName: true } },
        raisedBy: { select: { id: true, fullName: true } },
        supportContributions: {
          select: { supporterUserId: true, actionTaken: true },
        },
      },
      orderBy: { raisedAt: 'desc' },
      take: 60,
    });

    const today = toJakartaDateOnly(this.clockService.now());
    const visibleRows = await filterBlockersByVisibilityScope({
      prisma: this.prisma,
      today,
      tickets: rows || [],
      viewerUserId,
      mode: 'COLLABORATION_QUEUE',
    });

    return visibleRows.map((b: any) => ({
      id: b.id,
      code: formatShortBlockerCode(b.id),
      description: b.description,
      type: b.type,
      severity: b.severity,
      status: b.status,
      projectCodeReference: b.projectCodeReference || null,
      assignedOwnerName: b.assignedOwner?.fullName || null,
      raisedByName: b.raisedBy?.fullName || null,
    }));
  }

  async addDependency(
    actorUserId: string,
    blockerId: string,
    dto: AddBlockerDependencyDto,
  ) {
    if (blockerId === dto.dependsOnBlockerId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tiket kendala tidak dapat ditautkan dengan dirinya sendiri.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const [sourceTicket, targetTicket] = await Promise.all([
      this.prisma.blockerTicket.findUnique({ where: { id: blockerId } }),
      this.prisma.blockerTicket.findUnique({ where: { id: dto.dependsOnBlockerId } }),
    ]);

    if (!sourceTicket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala sumber tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }
    if (!targetTicket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala yang ingin ditautkan tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertCanManageDependencies(actorUserId, sourceTicket);

    const today = toJakartaDateOnly(this.clockService.now());
    const canSeeTarget = await canViewerAccessBlocker({
      prisma: this.prisma,
      today,
      ticket: targetTicket,
      viewerUserId: actorUserId,
      mode: 'COLLABORATION_QUEUE',
    });
    if (!canSeeTarget) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Anda tidak memiliki wewenang menautkan tiket kendala kategori sensitif tersebut.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const existing = await (this.prisma as any).blockerDependency.findFirst({
      where: {
        blockerId,
        dependsOnBlockerId: dto.dependsOnBlockerId,
      },
    });
    if (existing) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Keterkaitan antara ${formatShortBlockerCode(blockerId)} dan ${formatShortBlockerCode(dto.dependsOnBlockerId)} sudah terdaftar.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (dto.relationType === BlockerDependencyType.BLOCKS) {
      await assertNoBlockerDependencyCycle(this.prisma, blockerId, dto.dependsOnBlockerId);
    }

    const created = await (this.prisma as any).blockerDependency.create({
      data: {
        blockerId,
        dependsOnBlockerId: dto.dependsOnBlockerId,
        relationType: dto.relationType,
        note: dto.note?.trim() || null,
        createdByUserId: actorUserId,
      },
      include: {
        dependsOnBlocker: {
          select: {
            id: true,
            description: true,
            status: true,
            severity: true,
            type: true,
            assignedOwner: { select: { id: true, fullName: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    await this.writeAuditLog(actorUserId, 'BLOCKER_DEPENDENCY_ADDED', created.id, null, {
      blockerId,
      dependsOnBlockerId: dto.dependsOnBlockerId,
      relationType: dto.relationType,
      note: created.note,
    });

    await this.notifyDependencyChanged({
      action: 'ADDED',
      actorUserId,
      sourceTicket,
      targetTicket,
      relationType: dto.relationType,
      note: created.note,
    });

    return created;
  }

  async updateDependency(
    actorUserId: string,
    blockerId: string,
    dependencyId: string,
    dto: UpdateBlockerDependencyDto,
  ) {
    const existing = await (this.prisma as any).blockerDependency.findUnique({
      where: { id: dependencyId },
    });

    if (!existing || existing.blockerId !== blockerId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Relasi keterkaitan kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const sourceTicket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });
    if (sourceTicket) {
      await this.assertCanManageDependencies(actorUserId, sourceTicket);
    }

    if (
      dto.relationType === BlockerDependencyType.BLOCKS &&
      existing.relationType !== BlockerDependencyType.BLOCKS
    ) {
      await assertNoBlockerDependencyCycle(
        this.prisma,
        blockerId,
        existing.dependsOnBlockerId,
      );
    }

    const nextNote =
      dto.note === undefined ? existing.note : dto.note?.trim() || null;

    const updated = await (this.prisma as any).blockerDependency.update({
      where: { id: dependencyId },
      data: {
        relationType: dto.relationType,
        note: nextNote,
      },
      include: {
        dependsOnBlocker: {
          select: {
            id: true,
            description: true,
            status: true,
            severity: true,
            type: true,
            assignedOwner: { select: { id: true, fullName: true } },
            raisedBy: { select: { id: true, fullName: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_DEPENDENCY_UPDATED',
      dependencyId,
      {
        relationType: existing.relationType,
        note: existing.note,
      },
      {
        relationType: dto.relationType,
        note: nextNote,
      },
    );

    const targetTicket = await this.prisma.blockerTicket.findUnique({
      where: { id: existing.dependsOnBlockerId },
    });
    if (sourceTicket && targetTicket) {
      await this.notifyDependencyChanged({
        action: 'UPDATED',
        actorUserId,
        sourceTicket,
        targetTicket,
        relationType: dto.relationType,
        previousRelationType: existing.relationType,
        note: nextNote,
        previousNote: existing.note || null,
      });
    }

    return updated;
  }

  async removeDependency(actorUserId: string, blockerId: string, dependencyId: string) {
    const existing = await (this.prisma as any).blockerDependency.findUnique({
      where: { id: dependencyId },
    });

    if (!existing || existing.blockerId !== blockerId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Relasi keterkaitan kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const sourceTicket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });
    if (sourceTicket) {
      await this.assertCanManageDependencies(actorUserId, sourceTicket);
    }

    const targetTicket = await this.prisma.blockerTicket.findUnique({
      where: { id: existing.dependsOnBlockerId },
    });

    await (this.prisma as any).blockerDependency.delete({ where: { id: dependencyId } });

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_DEPENDENCY_REMOVED',
      dependencyId,
      {
        blockerId: existing.blockerId,
        dependsOnBlockerId: existing.dependsOnBlockerId,
        relationType: existing.relationType,
      },
      null,
    );

    if (sourceTicket && targetTicket) {
      await this.notifyDependencyChanged({
        action: 'REMOVED',
        actorUserId,
        sourceTicket,
        targetTicket,
        relationType: existing.relationType,
        note: existing.note || null,
      });
    }

    return { deleted: true, id: dependencyId };
  }

  private formatDependencyRelationLabel(relationType?: string | null): string {
    return relationType === BlockerDependencyType.BLOCKS
      ? 'Menunggu kendala tersebut selesai dulu'
      : 'Sekadar berkaitan';
  }

  private async resolveActorDisplayName(actorUserId: string): Promise<string> {
    if ((this.prisma as any).user?.findUnique) {
      try {
        const actor = await this.prisma.user.findUnique({
          where: { id: actorUserId },
          select: { fullName: true },
        });
        if (actor?.fullName) return actor.fullName;
      } catch {
        // Fallback aman
      }
    }
    return 'Rekan Tim';
  }

  private async notifyDependencyChanged(params: {
    action: 'ADDED' | 'UPDATED' | 'REMOVED';
    actorUserId: string;
    sourceTicket: Record<string, any>;
    targetTicket: Record<string, any>;
    relationType: BlockerDependencyType | string;
    previousRelationType?: BlockerDependencyType | string | null;
    note?: string | null;
    previousNote?: string | null;
  }): Promise<void> {
    const actorName = await this.resolveActorDisplayName(params.actorUserId);
    const now = this.clockService.now();
    const sourceTitle = extractBlockerTitle(
      params.sourceTicket.description,
      params.sourceTicket.id,
    );
    const targetTitle = extractBlockerTitle(
      params.targetTicket.description,
      params.targetTicket.id,
    );
    const relLabel = this.formatDependencyRelationLabel(params.relationType);
    const prevRelLabel = params.previousRelationType
      ? this.formatDependencyRelationLabel(params.previousRelationType)
      : null;
    const cleanNote = params.note?.trim() || null;
    const prevCleanNote = params.previousNote?.trim() || null;

    // Penerima tiket sumber: PIC & Pelapor tiket sumber (kecuali pelaku aksi sendiri)
    const sourceRecipients = Array.from(
      new Set(
        [params.sourceTicket.assignedOwnerId, params.sourceTicket.raisedByUserId].filter(
          (uid): uid is string => Boolean(uid) && uid !== params.actorUserId,
        ),
      ),
    );

    // Penerima tiket tujuan: PIC tiket tujuan (kecuali pelaku aksi sendiri dan yang sudah menerima notifikasi sumber)
    const targetPicId =
      params.targetTicket.assignedOwnerId &&
      params.targetTicket.assignedOwnerId !== params.actorUserId
        ? String(params.targetTicket.assignedOwnerId)
        : null;

    if (params.action === 'ADDED') {
      if (sourceRecipients.length > 0) {
        const lines = [
          `${actorName} menambahkan keterkaitan pada tiket kendala.`,
          `Tiket Utama: ${sourceTitle}`,
          `Tiket Terkait: ${targetTitle}`,
          `Jenis Hubungan: ${relLabel}`,
          ...(cleanNote ? [`Catatan Hubungan: ${cleanNote}`] : []),
        ];
        await this.sendNotifications(
          sourceRecipients,
          'BLOCKER_DEPENDENCY_ADDED',
          `[Keterkaitan Kendala Ditambahkan] ${sourceTitle}`,
          lines.join('\n'),
          `/blockers?ticketId=${params.sourceTicket.id}`,
          params.sourceTicket.id,
          now,
        );
      }

      if (targetPicId && !sourceRecipients.includes(targetPicId)) {
        const isBlocking = params.relationType === BlockerDependencyType.BLOCKS;
        const targetTitleHeader = isBlocking
          ? `[Tiket Anda Ditunggu Kendala Lain] ${targetTitle}`
          : `[Keterkaitan Kendala Ditambahkan] ${targetTitle}`;
        const lines = isBlocking
          ? [
              `${actorName} menautkan tiket kendala lain yang menunggu penyelesaian tiket Anda.`,
              `Tiket Anda (Prasyarat): ${targetTitle}`,
              `Tiket yang Menunggu: ${sourceTitle}`,
              'Jenis Hubungan: Menunggu kendala Anda selesai dulu',
              ...(cleanNote ? [`Catatan Hubungan: ${cleanNote}`] : []),
            ]
          : [
              `${actorName} menautkan tiket kendala lain yang berkaitan dengan tiket Anda.`,
              `Tiket Anda: ${targetTitle}`,
              `Tiket Terkait: ${sourceTitle}`,
              `Jenis Hubungan: ${relLabel}`,
              ...(cleanNote ? [`Catatan Hubungan: ${cleanNote}`] : []),
            ];
        await this.sendNotifications(
          [targetPicId],
          'BLOCKER_DEPENDENCY_ADDED',
          targetTitleHeader,
          lines.join('\n'),
          `/blockers?ticketId=${params.targetTicket.id}`,
          params.targetTicket.id,
          now,
        );
      }
      return;
    }

    if (params.action === 'UPDATED') {
      const relationChanged = Boolean(prevRelLabel && prevRelLabel !== relLabel);
      const noteChanged = (prevCleanNote || '') !== (cleanNote || '');
      const changedParts: string[] = [];
      if (relationChanged) changedParts.push('jenis hubungan');
      if (noteChanged) changedParts.push('catatan hubungan');

      const openingLine =
        changedParts.length > 0
          ? `${actorName} memperbarui keterkaitan antar tiket kendala, yaitu mengubah ${changedParts.join(' dan ')}.`
          : `${actorName} memperbarui keterkaitan antar tiket kendala.`;

      const relationSummary = relationChanged ? `${prevRelLabel} → ${relLabel}` : relLabel;
      const noteLine = noteChanged
        ? `Catatan Hubungan: ${prevCleanNote || '(kosong)'} → ${cleanNote || '(dihapus)'}`
        : cleanNote
          ? `Catatan Hubungan: ${cleanNote}`
          : null;

      const lines = [
        openingLine,
        `Tiket Utama: ${sourceTitle}`,
        `Tiket Terkait: ${targetTitle}`,
        `Jenis Hubungan: ${relationSummary}`,
        ...(noteLine ? [noteLine] : []),
      ];
      if (sourceRecipients.length > 0) {
        await this.sendNotifications(
          sourceRecipients,
          'BLOCKER_DEPENDENCY_UPDATED',
          `[Keterkaitan Kendala Diperbarui] ${sourceTitle}`,
          lines.join('\n'),
          `/blockers?ticketId=${params.sourceTicket.id}`,
          params.sourceTicket.id,
          now,
        );
      }
      if (targetPicId && !sourceRecipients.includes(targetPicId)) {
        await this.sendNotifications(
          [targetPicId],
          'BLOCKER_DEPENDENCY_UPDATED',
          `[Keterkaitan Kendala Diperbarui] ${targetTitle}`,
          lines.join('\n'),
          `/blockers?ticketId=${params.targetTicket.id}`,
          params.targetTicket.id,
          now,
        );
      }
      return;
    }

    // REMOVED
    const removedLines = [
      `${actorName} melepas keterkaitan antar tiket kendala.`,
      `Tiket Utama: ${sourceTitle}`,
      `Tiket Sebelumnya Terkait: ${targetTitle}`,
      `Jenis Hubungan Sebelumnya: ${relLabel}`,
    ];
    if (sourceRecipients.length > 0) {
      await this.sendNotifications(
        sourceRecipients,
        'BLOCKER_DEPENDENCY_REMOVED',
        `[Keterkaitan Kendala Dilepas] ${sourceTitle}`,
        removedLines.join('\n'),
        `/blockers?ticketId=${params.sourceTicket.id}`,
        params.sourceTicket.id,
        now,
      );
    }
    if (targetPicId && !sourceRecipients.includes(targetPicId)) {
      await this.sendNotifications(
        [targetPicId],
        'BLOCKER_DEPENDENCY_REMOVED',
        `[Keterkaitan Kendala Dilepas] ${targetTitle}`,
        removedLines.join('\n'),
        `/blockers?ticketId=${params.targetTicket.id}`,
        params.targetTicket.id,
        now,
      );
    }
  }

  private async assertCanManageDependencies(
    actorUserId: string,
    ticket: Record<string, any>,
  ): Promise<void> {
    if (!actorUserId) return;
    if (
      ticket.raisedByUserId === actorUserId ||
      ticket.assignedOwnerId === actorUserId
    ) {
      return;
    }
    if (!(this.prisma as any).organizationalAssignment?.findMany) {
      return;
    }
    const today = toJakartaDateOnly(this.clockService.now());
    const allowed = await canViewerAccessBlocker({
      prisma: this.prisma,
      today,
      ticket,
      viewerUserId: actorUserId,
      mode: 'STRICT_MANAGEMENT_AGING',
    });
    if (!allowed) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Hanya Pelapor, PIC tiket, atau pengelola berwenang yang dapat menambah atau menghapus ketergantungan tiket kendala.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
  }

  async pauseBlocker(actorUserId: string, blockerId: string, dto: PauseBlockerDto) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
        assignedOwner: { select: { id: true, fullName: true } },
        dependencies: {
          include: {
            dependsOnBlocker: { select: { id: true, status: true, description: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (!PAUSABLE_BLOCKER_STATUSES.includes(ticket.status)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          ticket.status === BlockerStatus.PAUSED
            ? 'Tiket kendala ini sudah dalam status Dijeda Sementara.'
            : 'Hanya tiket kendala aktif (Menunggu Respons / Sedang Ditangani) yang dapat dijeda.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const now = this.clockService.now();
    const cleanReason = (dto.reason || '').trim();
    const cleanExternalParty = dto.externalPartyName?.trim() || null;
    const cleanEvidenceNote = dto.evidenceNote?.trim() || null;
    let parsedExpectedResumeAt: Date | null = null;

    if (dto.expectedResumeAt) {
      const dt = new Date(dto.expectedResumeAt);
      if (Number.isNaN(dt.getTime())) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Tanggal estimasi lanjut tidak valid.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (dt.getTime() <= now.getTime()) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Tanggal estimasi lanjut harus berada di masa depan.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      parsedExpectedResumeAt = dt;
    }

    // Validasi ketat per kategori jeda (Poin #7 & #8)
    if (dto.category === BlockerPauseCategory.EXTERNAL_DEPENDENCY) {
      if (!cleanExternalParty || cleanExternalParty.length < 2) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Untuk jeda Ketergantungan Pihak Eksternal, wajib menyebutkan nama pihak luar yang ditunggu (mis. Klien, Vendor, Bank, atau Instansi).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (cleanReason.length < 10) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Jelaskan apa yang sedang ditunggu dari pihak eksternal (minimal 10 karakter).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    } else if (dto.category === BlockerPauseCategory.DEPENDENCY_WAIT) {
      // Izinkan menautkan prasyarat secara langsung saat menjeda jika dipilih di modal
      if (dto.dependencyBlockerId) {
        const alreadyLinked = (ticket.dependencies || []).some(
          (d: any) =>
            d.dependsOnBlockerId === dto.dependencyBlockerId &&
            d.relationType === BlockerDependencyType.BLOCKS,
        );
        if (!alreadyLinked) {
          await this.addDependency(actorUserId, blockerId, {
            dependsOnBlockerId: dto.dependencyBlockerId,
            relationType: BlockerDependencyType.BLOCKS,
            note: cleanReason,
          });
        }
      }

      const activeBlockingDeps = await (this.prisma as any).blockerDependency.findMany({
        where: {
          blockerId,
          relationType: BlockerDependencyType.BLOCKS,
          dependsOnBlocker: {
            status: { notIn: [...TERMINAL_OR_DONE_BLOCKER_STATUSES] },
          },
        },
        select: { id: true, dependsOnBlockerId: true },
      });

      if (!activeBlockingDeps || activeBlockingDeps.length === 0) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Jeda "Menunggu Blocker Lain" wajib memiliki minimal 1 tiket prasyarat (Menunggu Prasyarat) yang masih aktif.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    } else if (dto.category === BlockerPauseCategory.INTERNAL_JUSTIFIED) {
      if (cleanReason.length < MIN_INTERNAL_PAUSE_REASON_LEN) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Jeda Kondisi Internal wajib menyertakan alasan penundaan minimal ${MIN_INTERNAL_PAUSE_REASON_LEN} karakter agar dapat dipertanggungjawabkan ke pelapor dan atasan.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!parsedExpectedResumeAt) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Jeda Kondisi Internal wajib menentukan tanggal & jam rencana dilanjutkan.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const maxAllowedMs = now.getTime() + MAX_INTERNAL_PAUSE_DAYS * 24 * 60 * 60 * 1000;
      if (parsedExpectedResumeAt.getTime() > maxAllowedMs) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Estimasi lanjut untuk jeda Kondisi Internal maksimal ${MAX_INTERNAL_PAUSE_DAYS} hari ke depan.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!cleanEvidenceNote || cleanEvidenceNote.length < MIN_INTERNAL_EVIDENCE_LEN) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Jeda Kondisi Internal wajib mengisi Langkah Sementara Selama Menunggu minimal ${MIN_INTERNAL_EVIDENCE_LEN} karakter.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pausedAt: now,
        pauseCategory: dto.category,
        pauseReason: cleanReason,
        pauseExternalParty: cleanExternalParty,
        pauseExpectedResumeAt: parsedExpectedResumeAt,
        pausedByUserId: actorUserId,
        previousStatusBeforePause: ticket.status,
      },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
      },
    });

    const pauseLog = await (this.prisma as any).blockerPauseLog.create({
      data: {
        blockerId,
        category: dto.category,
        reason: cleanReason,
        externalPartyName: cleanExternalParty,
        evidenceNote: cleanEvidenceNote,
        expectedResumeAt: parsedExpectedResumeAt,
        pausedByUserId: actorUserId,
        pausedAt: now,
      },
    });

    const ticketTitle = extractBlockerTitle(ticket.description, blockerId);
    let actorName = 'Penanggung Jawab';
    if (actorUserId === ticket.assignedOwnerId && ticket.assignedOwner?.fullName) {
      actorName = ticket.assignedOwner.fullName;
    } else if (actorUserId === ticket.raisedByUserId && ticket.raisedBy?.fullName) {
      actorName = ticket.raisedBy.fullName;
    } else if ((this.prisma as any).user?.findUnique) {
      const actor = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { fullName: true },
      });
      if (actor?.fullName) actorName = actor.fullName;
    }

    const categoryLabel = BLOCKER_PAUSE_CATEGORY_LABELS[dto.category];
    const detailLines = [
      ...(cleanExternalParty ? [`Pihak Eksternal: ${cleanExternalParty}`] : []),
      `Alasan: ${cleanReason}`,
      ...(cleanEvidenceNote ? [`Langkah Sementara Selama Menunggu: ${cleanEvidenceNote}`] : []),
      ...(parsedExpectedResumeAt
        ? [`Estimasi Lanjut: ${formatWibDateTime(parsedExpectedResumeAt)}`]
        : []),
    ];
    const notificationLines = [
      `Judul Kendala: ${ticketTitle}`,
      `Dijeda Oleh: ${actorName}`,
      `Penyebab Jeda: ${categoryLabel}`,
      ...detailLines,
    ];

    if ((this.prisma as any).supportContribution?.create) {
      await this.prisma.supportContribution.create({
        data: {
          blockerId,
          supporterUserId: actorUserId,
          actionTaken: `${TICKET_PAUSED_ACTION_PREFIX} ${categoryLabel}`,
          resultNote: detailLines.join('\n'),
          createdAt: now,
        },
      });
    }

    await this.writeAuditLog(
      actorUserId,
      'BLOCKER_PAUSED',
      blockerId,
      { status: ticket.status, isPaused: false },
      {
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pauseCategory: dto.category,
        pauseReason: cleanReason,
        pauseExternalParty: cleanExternalParty,
        pauseExpectedResumeAt: parsedExpectedResumeAt,
        pauseLogId: pauseLog?.id || null,
      },
    );

    // Kirim notifikasi transparansi:
    // - Selalu ke Pelapor (jika bukan pelapor sendiri yang menjeda)
    // - Khusus INTERNAL_JUSTIFIED: otomatis ke Atasan Langsung PIC juga!
    const recipients = new Set<string>();
    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      recipients.add(ticket.raisedByUserId);
    }
    if (ticket.assignedOwnerId && ticket.assignedOwnerId !== actorUserId) {
      recipients.add(ticket.assignedOwnerId);
    }

    if (
      dto.category === BlockerPauseCategory.INTERNAL_JUSTIFIED &&
      (this.prisma as any).organizationalAssignment?.findFirst
    ) {
      const picOrg = await this.prisma.organizationalAssignment.findFirst({
        where: {
          userId: ticket.assignedOwnerId || actorUserId,
          endDate: null,
        },
        orderBy: { effectiveDate: 'desc' },
        select: { directManagerId: true },
      });
      if (picOrg?.directManagerId && picOrg.directManagerId !== actorUserId) {
        recipients.add(picOrg.directManagerId);
      }
    }

    await this.sendNotifications(
      Array.from(recipients),
      'BLOCKER_PAUSED',
      `Tiket Kendala Dijeda (${categoryLabel}): ${ticketTitle}`,
      `Kendala "${ticketTitle}" dijeda sementara oleh ${actorName} (hitungan batas waktu dihentikan sementara).\n${notificationLines.join('\n')}`,
      `/blockers?ticketId=${blockerId}`,
      blockerId,
      now,
    );

    return {
      ...updated,
      pauseLog,
      slaMetrics: computeAdaptiveSlaMetrics(updated, now),
    };
  }

  async resumeBlocker(
    actorUserId: string,
    blockerId: string,
    dto: ResumeBlockerDto = {},
    options?: { isAutoResumed?: boolean; systemReason?: string },
  ) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.status !== BlockerStatus.PAUSED && !ticket.isPaused) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tiket kendala ini tidak sedang dalam status Dijeda.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const now = this.clockService.now();
    const pausedAtMs = ticket.pausedAt ? new Date(ticket.pausedAt).getTime() : now.getTime();
    const sessionSeconds = Math.max(0, Math.round((now.getTime() - pausedAtMs) / 1000));
    const nextTotalPausedSeconds = Math.max(0, Number(ticket.totalPausedSeconds || 0)) + sessionSeconds;
    const restoredStatus =
      ticket.previousStatusBeforePause &&
      PAUSABLE_BLOCKER_STATUSES.includes(ticket.previousStatusBeforePause)
        ? ticket.previousStatusBeforePause
        : BlockerStatus.ACKNOWLEDGED;

    // SLA Adaptif: perpanjang targetResolutionAt secara adil (menghormati Mode Jam Kerja bila tersedia)
    let nextTargetResolutionAt = ticket.targetResolutionAt
      ? new Date(new Date(ticket.targetResolutionAt).getTime() + sessionSeconds * 1000)
      : null;

    let operatingContext: AdaptiveSlaOperatingContext | undefined;
    if (this.operatingHoursCalculator) {
      const pausedAtDate = ticket.pausedAt ? new Date(ticket.pausedAt) : now;
      const holidays = await this.loadHolidaysSet(pausedAtDate);
      const policyCfg = await this.loadNormalizedSlaPolicy();
      const ticketMode: SlaClockModeLike =
        (ticket as any).slaClockMode === 'EMERGENCY_24_7'
          ? 'EMERGENCY_24_7'
          : 'BUSINESS_HOURS';

      if (ticket.targetResolutionAt && ticketMode === 'BUSINESS_HOURS') {
        const oldTarget = new Date(ticket.targetResolutionAt);
        if (oldTarget.getTime() > pausedAtDate.getTime()) {
          const remainingWorkingSecs =
            this.operatingHoursCalculator.calculateActiveElapsedSeconds(
              pausedAtDate,
              oldTarget,
              'BUSINESS_HOURS',
              [],
              holidays,
              policyCfg,
            );
          nextTargetResolutionAt = this.operatingHoursCalculator.calculateTargetTime(
            now,
            remainingWorkingSecs / 60,
            'BUSINESS_HOURS',
            holidays,
            policyCfg,
          );
        }
      }
      operatingContext = {
        calculator: this.operatingHoursCalculator,
        holidays,
        policy: policyCfg,
      };
    }

    const cleanNote =
      options?.systemReason ||
      dto.resumeNote?.trim() ||
      'Penanganan tiket dilanjutkan kembali; jam SLA disesuaikan otomatis dengan durasi jeda.';

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: restoredStatus,
        isPaused: false,
        pausedAt: null,
        pauseCategory: null,
        pauseReason: null,
        pauseExternalParty: null,
        pauseExpectedResumeAt: null,
        pausedByUserId: null,
        previousStatusBeforePause: null,
        totalPausedSeconds: nextTotalPausedSeconds,
        ...(nextTargetResolutionAt ? { targetResolutionAt: nextTargetResolutionAt } : {}),
      },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
      },
    });

    if ((this.prisma as any).blockerPauseLog?.findFirst) {
      const openLog = await (this.prisma as any).blockerPauseLog.findFirst({
        where: { blockerId, resumedAt: null },
        orderBy: { pausedAt: 'desc' },
      });
      if (openLog) {
        await (this.prisma as any).blockerPauseLog.update({
          where: { id: openLog.id },
          data: {
            resumedByUserId: actorUserId,
            resumedAt: now,
            resumeNote: cleanNote,
            durationSeconds: sessionSeconds,
            isAutoResumed: Boolean(options?.isAutoResumed),
          },
        });
      }
    }

    const durationLabel = formatPauseDurationLabel(sessionSeconds);
    if ((this.prisma as any).supportContribution?.create) {
      await this.prisma.supportContribution.create({
        data: {
          blockerId,
          supporterUserId: actorUserId,
          actionTaken: options?.isAutoResumed
            ? `${TICKET_RESUMED_ACTION_PREFIX} Dilanjutkan Otomatis (Prasyarat Selesai)`
            : `${TICKET_RESUMED_ACTION_PREFIX} Penanganan Dilanjutkan`,
          resultNote: `Durasi jeda sesi ini: ${durationLabel} (target SLA disesuaikan otomatis).\nCatatan: ${cleanNote}`,
          createdAt: now,
        },
      });
    }

    await this.writeAuditLog(
      actorUserId,
      options?.isAutoResumed ? 'BLOCKER_AUTO_RESUMED' : 'BLOCKER_RESUMED',
      blockerId,
      {
        status: BlockerStatus.PAUSED,
        targetResolutionAt: ticket.targetResolutionAt,
        totalPausedSeconds: ticket.totalPausedSeconds,
      },
      {
        status: restoredStatus,
        targetResolutionAt: nextTargetResolutionAt,
        totalPausedSeconds: nextTotalPausedSeconds,
        sessionSeconds,
        isAutoResumed: Boolean(options?.isAutoResumed),
      },
    );

    const recipients = new Set<string>();
    if (ticket.raisedByUserId && (options?.isAutoResumed || ticket.raisedByUserId !== actorUserId)) {
      recipients.add(ticket.raisedByUserId);
    }
    if (
      ticket.assignedOwnerId &&
      (options?.isAutoResumed || ticket.assignedOwnerId !== actorUserId)
    ) {
      recipients.add(ticket.assignedOwnerId);
    }

    const ticketTitle = extractBlockerTitle(ticket.description, blockerId);
    await this.sendNotifications(
      Array.from(recipients),
      'BLOCKER_RESUMED',
      options?.isAutoResumed
        ? `Kendala Dilanjutkan Otomatis (Prasyarat Selesai): ${ticketTitle}`
        : `Penanganan Kendala Dilanjutkan: ${ticketTitle}`,
      `Kendala "${ticketTitle}" kembali aktif ditangani setelah jeda ${durationLabel}. Target batas penanganan telah disesuaikan otomatis.\nJudul Kendala: ${ticketTitle}\nDurasi Jeda: ${durationLabel}\nCatatan: ${cleanNote}`,
      `/blockers?ticketId=${blockerId}`,
      blockerId,
      now,
    );

    return {
      ...updated,
      sessionPausedSeconds: sessionSeconds,
      slaMetrics: computeAdaptiveSlaMetrics(updated, now, operatingContext),
    };
  }

  /**
   * Dipanggil otomatis ketika tiket prasyarat (Blocker B) tuntas (RESOLVED / CLOSED / ACCEPTED_RISK):
   * - Memeriksa semua tiket Blocker A yang menunggu B (relasi BLOCKS).
   * - Jika seluruh prasyarat Blocker A sudah tuntas:
   *   1) Jika Blocker A sedang dijeda karena DEPENDENCY_WAIT -> otomatis Auto-Resume!
   *   2) Mengirim notifikasi BLOCKER_DEPENDENCY_UNBLOCKED ke PIC & Pelapor Blocker A.
   */
  async handlePrerequisiteCompleted(
    completedBlockerId: string,
    actorUserId: string,
  ): Promise<{ autoResumedIds: string[]; notifiedTicketIds: string[] }> {
    const autoResumedIds: string[] = [];
    const notifiedTicketIds: string[] = [];

    if (!(this.prisma as any).blockerDependency?.findMany) {
      return { autoResumedIds, notifiedTicketIds };
    }

    const waitingLinks = await (this.prisma as any).blockerDependency.findMany({
      where: {
        dependsOnBlockerId: completedBlockerId,
        relationType: BlockerDependencyType.BLOCKS,
      },
      include: {
        blocker: {
          include: {
            dependencies: {
              where: { relationType: BlockerDependencyType.BLOCKS },
              include: {
                dependsOnBlocker: { select: { id: true, status: true } },
              },
            },
          },
        },
      },
    });

    let completedTitle = formatShortBlockerCode(completedBlockerId);
    if ((this.prisma as any).blockerTicket?.findUnique) {
      const completedTicket = await this.prisma.blockerTicket.findUnique({
        where: { id: completedBlockerId },
        select: { description: true },
      });
      if (completedTicket?.description) {
        completedTitle = extractBlockerTitle(completedTicket.description, completedBlockerId);
      }
    }
    const now = this.clockService.now();

    for (const link of waitingLinks || []) {
      const dependentTicket = link.blocker;
      if (!dependentTicket) continue;
      if (TERMINAL_OR_DONE_BLOCKER_STATUSES.includes(dependentTicket.status)) continue;

      const remainingOpenPrereqs = (dependentTicket.dependencies || []).filter(
        (d: any) =>
          d.dependsOnBlockerId !== completedBlockerId &&
          !TERMINAL_OR_DONE_BLOCKER_STATUSES.includes(d.dependsOnBlocker?.status),
      );

      if (remainingOpenPrereqs.length > 0) {
        continue;
      }

      const dependentTitle = extractBlockerTitle(dependentTicket.description, dependentTicket.id);
      if (
        dependentTicket.status === BlockerStatus.PAUSED &&
        dependentTicket.pauseCategory === BlockerPauseCategory.DEPENDENCY_WAIT
      ) {
        await this.resumeBlocker(
          actorUserId,
          dependentTicket.id,
          {},
          {
            isAutoResumed: true,
            systemReason: `Seluruh kendala prasyarat (termasuk "${completedTitle}") telah selesai. Penanganan "${dependentTitle}" dilanjutkan otomatis.`,
          },
        );
        autoResumedIds.push(dependentTicket.id);
      } else {
        const recipients = Array.from(
          new Set(
            [dependentTicket.assignedOwnerId, dependentTicket.raisedByUserId].filter(Boolean),
          ),
        ) as string[];
        await this.sendNotifications(
          recipients,
          'BLOCKER_DEPENDENCY_UNBLOCKED',
          `Prasyarat Selesai — Kendala Siap Dilanjutkan: ${dependentTitle}`,
          `Kendala prasyarat "${completedTitle}" telah selesai ditangani. Seluruh ketergantungan untuk "${dependentTitle}" kini sudah terbuka dan siap dituntaskan.\nJudul Kendala: ${dependentTitle}\nPrasyarat Selesai: ${completedTitle}`,
          `/blockers?ticketId=${dependentTicket.id}`,
          dependentTicket.id,
          now,
        );
      }

      notifiedTicketIds.push(dependentTicket.id);
    }

    return { autoResumedIds, notifiedTicketIds };
  }

  private async writeAuditLog(
    actorUserId: string,
    actionCode: string,
    relatedEntityId: string,
    valueBefore: any,
    valueAfter: any,
  ) {
    if (!(this.prisma as any).auditLog?.create) return;
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode,
          relatedEntityType: 'blocker_tickets',
          relatedEntityId,
          valueBefore: valueBefore ?? undefined,
          valueAfter: valueAfter ?? undefined,
        },
      });
    } catch {
      // Abaikan kegagalan audit pada mock pengujian
    }
  }

  private async sendNotifications(
    recipientUserIds: string[],
    triggerType: string,
    title: string,
    message: string,
    actionUrl: string,
    relatedEntityId: string,
    now: Date,
  ) {
    if (!(this.prisma as any).notification?.create || recipientUserIds.length === 0) return;
    const safeTitle = title.length <= 200 ? title : `${title.slice(0, 197)}...`;
    for (const recipientUserId of recipientUserIds) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId,
            triggerType,
            channel: NotificationChannel.IN_APP_CENTER,
            title: safeTitle,
            message,
            actionUrl,
            relatedEntityType: 'blocker_tickets',
            relatedEntityId,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Abaikan kegagalan notifikasi agar mutasi utama tetap aman
      }
    }
  }

  private async loadNormalizedSlaPolicy(): Promise<OperatingHoursPolicyConfig> {
    const calc = this.operatingHoursCalculator || new OperatingHoursCalculator();
    const fallback = CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA] as BlockerSlaConfig;
    try {
      const policy = await this.policyService?.getActivePolicy(PolicyCategory.BLOCKER_SLA);
      const configured = (policy?.configurationValues as Partial<BlockerSlaConfig> | undefined) || {};
      return calc.normalizePolicy({ ...fallback, ...configured });
    } catch {
      return calc.normalizePolicy(fallback);
    }
  }

  private async loadHolidaysSet(baseDate: Date): Promise<Set<string>> {
    if (!(this.prisma as any).companyHoliday?.findMany) {
      return new Set<string>();
    }
    try {
      const from = new Date(baseDate.getTime() - 14 * 86_400_000);
      const to = new Date(baseDate.getTime() + 60 * 86_400_000);
      const rows = await (this.prisma as any).companyHoliday.findMany({
        where: { holidayDate: { gte: from, lte: to } },
        select: { holidayDate: true },
      });
      return new Set<string>(
        (rows || []).map((r: any) => new Date(r.holidayDate).toISOString().slice(0, 10)),
      );
    } catch {
      return new Set<string>();
    }
  }
}
