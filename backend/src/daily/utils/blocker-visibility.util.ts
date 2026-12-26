import { CanonicalFunction, CanonicalRole } from '@prisma/client';
import { DYNAMIC_BLOCKER_DIVISION_ROUTING } from '../constants/blocker-taxonomy.defaults';

/**
 * 4 Kategori Blocker Sensitif yang hanya boleh dilihat dan diakses oleh pihak
 * yang terlibat langsung atau berada dalam garis wewenang struktural/proyek/kategori terkait.
 * 12 kategori lainnya bersifat Non-Sensitif dan terbuka untuk kolaborasi Beri Bantuan.
 */
export const SENSITIVE_BLOCKER_TYPES = [
  'LEGAL',
  'FINANCE',
  'RESOURCE',
  'APPROVAL',
] as const;

const SENSITIVE_BLOCKER_TYPES_SET = new Set<string>(SENSITIVE_BLOCKER_TYPES);

export function isSensitiveBlockerType(type?: string | null): boolean {
  const code = String(type || '')
    .trim()
    .toUpperCase();
  return code.length > 0 && SENSITIVE_BLOCKER_TYPES_SET.has(code);
}

export type BlockerVisibilityMode =
  | 'COLLABORATION_QUEUE'
  | 'STRICT_MANAGEMENT_AGING';

const PIC_TRANSFER_REQUEST_PREFIX = '[PIC_TRANSFER_REQUEST:';

function parsePendingPicTransferTargetUserId(
  actionTaken?: string | null,
): string | null {
  const raw = String(actionTaken || '').trim();
  if (!raw.startsWith(PIC_TRANSFER_REQUEST_PREFIX)) return null;
  const closeIdx = raw.indexOf(']');
  if (closeIdx < 0) return null;
  const inner = raw.slice(PIC_TRANSFER_REQUEST_PREFIX.length, closeIdx);
  const colonIdx = inner.indexOf(':');
  const targetUserId = (
    colonIdx >= 0 ? inner.slice(0, colonIdx) : inner
  ).trim();
  return targetUserId || null;
}

function getProjectDivisions(mapping?: {
  involvedFunction?: CanonicalFunction | null;
  involvedFunctions?: CanonicalFunction[] | null;
} | null): CanonicalFunction[] {
  if (!mapping) return [];
  const list = Array.isArray(mapping.involvedFunctions)
    ? mapping.involvedFunctions.filter(Boolean)
    : [];
  if (list.length > 0) {
    return Array.from(new Set(list));
  }
  return mapping.involvedFunction ? [mapping.involvedFunction] : [];
}

function activeDateWhere(today: Date) {
  return {
    effectiveDate: { lte: today },
    OR: [{ endDate: null }, { endDate: { gte: today } }],
  };
}

function activeProjectAuthorityWhere(today: Date) {
  return {
    effectiveDate: { lte: today },
    OR: [{ endDate: null }, { endDate: { gt: today } }],
  };
}

export async function filterBlockersByVisibilityScope<
  T extends Record<string, any>,
>(params: {
  prisma: any;
  today: Date;
  tickets: T[];
  viewerUserId?: string | null;
  mode: BlockerVisibilityMode;
}): Promise<T[]> {
  const { prisma, today, tickets, viewerUserId, mode } = params;
  if (!viewerUserId || tickets.length === 0) {
    return tickets;
  }

  // Pada mode COLLABORATION_QUEUE, seluruh tiket Non-Sensitif dapat dilihat oleh pengguna aktif.
  // Kita hanya perlu mengevaluasi cakupan ketat apabila terdapat minimal 1 tiket Sensitif.
  if (mode === 'COLLABORATION_QUEUE') {
    const hasAnySensitive = tickets.some((t) =>
      isSensitiveBlockerType(t?.type),
    );
    if (!hasAnySensitive) {
      return tickets;
    }
  }

  if (!prisma?.organizationalAssignment?.findMany) {
    return tickets;
  }

  // Jika tiket sensitif belum menyertakan supportContributions (mis. hasil findUnique ringkas), muat secara ringan
  const missingSupportIds = tickets
    .filter(
      (t) =>
        (mode === 'STRICT_MANAGEMENT_AGING' ||
          isSensitiveBlockerType(t?.type)) &&
        !Array.isArray(t?.supportContributions) &&
        Boolean(t?.id),
    )
    .map((t) => String(t.id));

  const extraSupportByBlockerId = new Map<string, any[]>();
  if (missingSupportIds.length > 0 && prisma?.supportContribution?.findMany) {
    const rows = await prisma.supportContribution.findMany({
      where: { blockerId: { in: missingSupportIds } },
      select: { blockerId: true, supporterUserId: true, actionTaken: true },
    });
    for (const r of rows || []) {
      const list = extraSupportByBlockerId.get(r.blockerId) || [];
      list.push(r);
      extraSupportByBlockerId.set(r.blockerId, list);
    }
  }

  const [
    activeAssignments,
    activeProjectMappings,
    activeTempDelegations,
    viewerCategoryOwnerRows,
  ] = await Promise.all([
    prisma.organizationalAssignment.findMany({
      where: activeDateWhere(today),
      select: {
        userId: true,
        role: true,
        function: true,
        directManagerId: true,
      },
    }),
    prisma.projectAuthorityMapping?.findMany
      ? prisma.projectAuthorityMapping.findMany({
          where: activeProjectAuthorityWhere(today),
          select: {
            projectCode: true,
            projectManagerId: true,
            escalationReviewerId: true,
            involvedFunction: true,
            involvedFunctions: true,
          },
        })
      : Promise.resolve([]),
    prisma.temporaryReviewerAssignment?.findMany
      ? prisma.temporaryReviewerAssignment.findMany({
          where: {
            delegateUserId: viewerUserId,
            effectiveDate: { lte: today },
            expiryDate: { gte: today },
          },
          select: { targetFunction: true },
        })
      : Promise.resolve([]),
    prisma.blockerCategoryOwner?.findMany
      ? prisma.blockerCategoryOwner.findMany({
          where: {
            ownerUserId: viewerUserId,
            ...activeDateWhere(today),
          },
          select: { blockerType: true },
        })
      : Promise.resolve([]),
  ]);

  const assignmentsByUserId = new Map<
    string,
    Array<{
      role: string;
      function: CanonicalFunction;
      directManagerId: string | null;
    }>
  >();
  for (const assign of (activeAssignments as any[]) || []) {
    const list = assignmentsByUserId.get(assign.userId) || [];
    list.push({
      role: assign.role,
      function: assign.function,
      directManagerId: assign.directManagerId ?? null,
    });
    assignmentsByUserId.set(assign.userId, list);
  }

  const viewerAssignments = assignmentsByUserId.get(viewerUserId) || [];
  const isUniversalViewer = viewerAssignments.some(
    (a) =>
      a.role === CanonicalRole.CEO_MANAGEMENT ||
      a.role === CanonicalRole.HRGA ||
      a.role === CanonicalRole.SYSTEM_ADMIN,
  );
  if (isUniversalViewer) {
    return tickets;
  }

  const tempDelegateFunctions = new Set<CanonicalFunction>(
    ((activeTempDelegations as any[]) || [])
      .map((d) => d.targetFunction)
      .filter(Boolean),
  );
  const headFunctions = new Set<CanonicalFunction>(
    viewerAssignments
      .filter((a) => a.role === CanonicalRole.HEAD)
      .map((a) => a.function),
  );
  const crossFunctionalLeaderFunctions = new Set<CanonicalFunction>([
    ...viewerAssignments
      .filter(
        (a) =>
          a.role === CanonicalRole.HEAD || a.role === CanonicalRole.SUPERVISOR,
      )
      .map((a) => a.function),
    ...tempDelegateFunctions,
  ]);
  const viewerOwnedCategories = new Set<string>(
    ((viewerCategoryOwnerRows as any[]) || [])
      .map((r) => String(r.blockerType))
      .filter(Boolean),
  );

  const projectMappingByCode = new Map<string, any>();
  for (const mapping of (activeProjectMappings as any[]) || []) {
    if (
      mapping.projectCode &&
      !projectMappingByCode.has(mapping.projectCode)
    ) {
      projectMappingByCode.set(mapping.projectCode, mapping);
    }
  }

  const isHierarchicalSuperiorOf = (targetUserId?: string | null): boolean => {
    if (!targetUserId) return false;
    const queue: string[] = [targetUserId];
    const visited = new Set<string>([targetUserId]);
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const assigns = assignmentsByUserId.get(currentId) || [];
      for (const a of assigns) {
        const mgrId = a.directManagerId;
        if (!mgrId) continue;
        if (mgrId === viewerUserId) return true;
        if (!visited.has(mgrId)) {
          visited.add(mgrId);
          queue.push(mgrId);
        }
      }
    }
    return false;
  };

  const userBelongsToAllowedDivision = (
    targetUserId?: string | null,
  ): boolean => {
    if (!targetUserId) return false;
    const assigns = assignmentsByUserId.get(targetUserId) || [];
    return assigns.some(
      (a) => headFunctions.has(a.function) || tempDelegateFunctions.has(a.function),
    );
  };

  const isAuthorizedInStrictScope = (ticket: Record<string, any>): boolean => {
    const reporterId = ticket.raisedByUserId || ticket.raisedBy?.id || null;
    const ownerId = ticket.assignedOwnerId || ticket.assignedOwner?.id || null;

    // 1. Pihak langsung di tiket (Pelapor, PIC, Kontributor Bantuan, atau calon PIC pada pengalihan PIC aktif)
    if (reporterId === viewerUserId || ownerId === viewerUserId) {
      return true;
    }
    const supportRows: any[] = Array.isArray(ticket.supportContributions)
      ? ticket.supportContributions
      : extraSupportByBlockerId.get(String(ticket.id || '')) || [];

    if (
      supportRows.some(
        (entry: any) =>
          (entry?.supporterUserId || entry?.supporter?.id) === viewerUserId,
      )
    ) {
      return true;
    }

    const pendingTransferEntry = supportRows.find((e: any) =>
      String(e?.actionTaken || '')
        .trim()
        .startsWith(PIC_TRANSFER_REQUEST_PREFIX),
    );
    const pendingTargetUserId = pendingTransferEntry
      ? parsePendingPicTransferTargetUserId(pendingTransferEntry.actionTaken)
      : null;
    if (
      pendingTargetUserId &&
      (pendingTargetUserId === viewerUserId ||
        isHierarchicalSuperiorOf(pendingTargetUserId) ||
        userBelongsToAllowedDivision(pendingTargetUserId))
    ) {
      return true;
    }

    // 2. Rantai atasan struktural dari Pelapor atau PIC
    if (
      isHierarchicalSuperiorOf(reporterId) ||
      isHierarchicalSuperiorOf(ownerId)
    ) {
      return true;
    }

    // 3. Kepala Divisi (HEAD) atau Reviewer Sementara aktif pada divisi Pelapor atau divisi PIC
    if (
      userBelongsToAllowedDivision(reporterId) ||
      userBelongsToAllowedDivision(ownerId)
    ) {
      return true;
    }

    // 4. Pemegang otoritas proyek (PM, Pengarah Proyek, atau Head/Reviewer Sementara divisi proyek)
    if (ticket.projectCodeReference) {
      const mapping = projectMappingByCode.get(ticket.projectCodeReference);
      if (mapping) {
        if (
          mapping.projectManagerId === viewerUserId ||
          mapping.escalationReviewerId === viewerUserId
        ) {
          return true;
        }
        const projectDivisions = getProjectDivisions(mapping);
        if (
          projectDivisions.some(
            (div) => headFunctions.has(div) || tempDelegateFunctions.has(div),
          )
        ) {
          return true;
        }
      }
    }

    // 5. Penanggung Jawab Kategori resmi atau pimpinan divisi tujuan kategori
    if (ticket.type && viewerOwnedCategories.has(String(ticket.type))) {
      return true;
    }
    if (
      ticket.waitingForFunction &&
      crossFunctionalLeaderFunctions.has(ticket.waitingForFunction)
    ) {
      return true;
    }
    const routedDivision = DYNAMIC_BLOCKER_DIVISION_ROUTING[ticket.type || ''];
    if (
      routedDivision &&
      crossFunctionalLeaderFunctions.has(routedDivision.function)
    ) {
      return true;
    }

    return false;
  };

  return tickets.filter((ticket) => {
    if (
      mode === 'COLLABORATION_QUEUE' &&
      !isSensitiveBlockerType(ticket?.type)
    ) {
      return true;
    }
    return isAuthorizedInStrictScope(ticket);
  });
}

export async function canViewerAccessBlocker(params: {
  prisma: any;
  today: Date;
  ticket: Record<string, any>;
  viewerUserId?: string | null;
  mode: BlockerVisibilityMode;
}): Promise<boolean> {
  const { prisma, today, ticket, viewerUserId, mode } = params;
  if (!viewerUserId) return true;
  if (mode === 'COLLABORATION_QUEUE' && !isSensitiveBlockerType(ticket?.type)) {
    return true;
  }
  const allowed = await filterBlockersByVisibilityScope({
    prisma,
    today,
    tickets: [ticket],
    viewerUserId,
    mode,
  });
  return allowed.length > 0;
}
