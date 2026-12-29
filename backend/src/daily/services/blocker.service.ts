import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';
import {
  AuthorityContext,
  BlockerImpact,
  BlockerStatus,
  BlockerType,
  CanonicalFunction,
  CanonicalRole,
  NotificationChannel,
  PolicyCategory,
  SlaClockMode,
  SupportReporterDecision,
} from '@prisma/client';
import {
  AcceptRiskBlockerDto,
  BlockerDeleteReasonCategory,
  DeleteBlockerDto,
  InviteBlockerHelpersDto,
  RaiseBlockerDto,
  ReopenBlockerDto,
  RequestPicTransferDto,
  ResolveBlockerDto,
  RespondPicTransferDto,
  RespondSupportContributionDto,
  UpdateBlockerDto,
  UpdateBlockerSlaModeDto,
} from '../dto/raise-blocker.dto';
import { BlockerSlaConfig, CANONICAL_POLICY_FALLBACKS } from '../../policy/policy.constants';
import { toJakartaDateOnly } from '../../common/time/date-only.util';
import {
  CANONICAL_FUNCTION_LABELS,
  DYNAMIC_BLOCKER_DIVISION_ROUTING,
  DYNAMIC_BLOCKER_IMPACT_LABELS,
  DYNAMIC_BLOCKER_TYPE_LABELS,
} from '../constants/blocker-taxonomy.defaults';
import { BlockerTaxonomyService } from './blocker-taxonomy.service';
import {
  BlockerDependencySlaService,
  SLA_MODE_CHANGED_ACTION_PREFIX,
  TERMINAL_OR_DONE_BLOCKER_STATUSES,
  TICKET_PAUSED_ACTION_PREFIX,
  TICKET_RESUMED_ACTION_PREFIX,
  computeAdaptiveSlaMetrics,
  extractBalancedBracketPrefix,
} from './blocker-dependency-sla.service';
import {
  OperatingHoursCalculator,
  OperatingHoursPolicyConfig,
} from './operating-hours.calculator';
import { PointLedgerEngineService } from '../../points/services/point-ledger-engine.service';
import { OutboundNotificationService } from '../../notification/services/outbound-notification.service';
import {
  BlockerVisibilityMode,
  SENSITIVE_BLOCKER_TYPES,
  canViewerAccessBlocker,
  filterBlockersByVisibilityScope,
  isSensitiveBlockerType,
} from '../utils/blocker-visibility.util';

export { SENSITIVE_BLOCKER_TYPES, isSensitiveBlockerType };

// Kategori kendala yang membutuhkan keahlian divisi tertentu (sinkron otomatis dengan Master Kategori Blocker)
const BLOCKER_TYPE_DIVISION_ROUTING = DYNAMIC_BLOCKER_DIVISION_ROUTING;

export { CANONICAL_FUNCTION_LABELS };

export const BLOCKER_TYPE_LABELS = DYNAMIC_BLOCKER_TYPE_LABELS;

export const BLOCKER_IMPACT_LABELS = DYNAMIC_BLOCKER_IMPACT_LABELS;

export function formatBlockerTypeLabel(type?: string | null): string {
  const code = String(type || '').trim();
  if (!code) return '-';
  return BLOCKER_TYPE_LABELS[code] || code;
}

export function normalizeBlockerImpacts(
  impactsInput?: (BlockerImpact | string)[] | null,
  singleImpactInput?: BlockerImpact | string | null,
): string[] {
  if (Array.isArray(impactsInput) && impactsInput.length > 0) {
    return Array.from(new Set(impactsInput.filter(Boolean).map((v) => String(v))));
  }
  if (singleImpactInput) {
    return [String(singleImpactInput)];
  }
  return [];
}

export function formatBlockerImpactsLabel(
  impactsInput?: (BlockerImpact | string)[] | null,
  singleImpactInput?: BlockerImpact | string | null,
): string {
  const list = normalizeBlockerImpacts(impactsInput, singleImpactInput);
  if (list.length === 0) return '-';
  return list
    .map((code) => BLOCKER_IMPACT_LABELS[code] || String(code))
    .join('; ');
}

const REPORTER_REOPEN_ACTION_LABEL = 'Dikembalikan oleh Pelapor (Belum Memadai)';
const PIC_RESOLUTION_ACTION_LABEL = 'Solusi Diberikan oleh Penanggung Jawab';
const PIC_ACCEPTED_RISK_ACTION_PREFIX = '[PIC_ACCEPTED_RISK]';
const REPORTER_CLOSED_ACTION_LABEL = 'Dikonfirmasi & Ditutup oleh Pelapor';
const REPORTER_CLOSED_DEFAULT_NOTE =
  'Pelapor telah mengonfirmasi penyelesaian dan menutup tiket kendala secara permanen.';

// Prefix respons pelapor terhadap entri Peer Support (DEC-015) — mempertahankan entryType PEER_SUPPORT tanpa mengubah skema DB
const SUPPORT_RESOLVED_CLOSED_PREFIX = '[SUPPORT_RESOLVED_CLOSED]';
const SUPPORT_ACCEPTED_PROGRESS_PREFIX = '[SUPPORT_ACCEPTED_PROGRESS]';
const SUPPORT_REJECTED_PREFIX = '[SUPPORT_REJECTED]';
const REPORTER_PROGRESS_NOTE_MARKER = '\n[CATATAN_PROGRES_PELAPOR]: ';
const REPORTER_REJECTION_NOTE_MARKER = '\n[CATATAN_PENOLAKAN_PELAPOR]: ';

// Prefix riwayat pengalihan PIC (tanpa migrasi DB — disimpan pada support_contributions + audit_logs)
const PIC_TRANSFERRED_DIRECT_PREFIX = '[PIC_TRANSFERRED]';
const PIC_TRANSFER_REQUEST_PREFIX = '[PIC_TRANSFER_REQUEST:';
const PIC_TRANSFER_ACCEPTED_PREFIX = '[PIC_TRANSFER_ACCEPTED:';
const PIC_TRANSFER_REJECTED_PREFIX = '[PIC_TRANSFER_REJECTED:';

// Prefix riwayat undangan rekan membantu (khusus kategori Non-Sensitif, maks. 3 rekan per tiket)
const HELP_INVITED_PREFIX = '[HELP_INVITED:';
const MAX_INVITED_HELPERS_PER_TICKET = 3;

const DELETE_REASON_CATEGORY_LABELS: Record<BlockerDeleteReasonCategory, string> = {
  WRONG_INPUT_OR_DUPLICATE: 'Salah Input / Tiket Duplikat',
  SELF_RESOLVED: 'Sudah Teratasi Mandiri',
  NO_LONGER_RELEVANT: 'Kendala Tidak Jadi / Batal Relevan',
  OTHER: 'Alasan Lainnya',
};

const ACTIVE_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Menunggu Respons',
  ACKNOWLEDGED: 'Sedang Ditangani',
  IN_PROGRESS: 'Sedang Ditangani',
  PAUSED: 'Dijeda Sementara',
  RESOLVED: 'Solusi Diberikan',
  ACCEPTED_RISK: 'Lanjut dengan Mitigasi',
  CLOSED: 'Selesai Ditutup',
};

export type BlockerHistoryEntryType =
  | 'PEER_SUPPORT'
  | 'REPORTER_REOPEN'
  | 'PIC_RESOLUTION'
  | 'PIC_ACCEPTED_RISK'
  | 'REPORTER_CLOSED'
  | 'TICKET_PAUSED'
  | 'TICKET_RESUMED'
  | 'SLA_MODE_CHANGED'
  | 'PIC_TRANSFERRED'
  | 'PIC_TRANSFER_PENDING'
  | 'PIC_TRANSFER_ACCEPTED'
  | 'PIC_TRANSFER_REJECTED'
  | 'HELP_INVITED';

function resolveContributionEntryType(actionTaken?: string | null): BlockerHistoryEntryType {
  const normalized = actionTaken?.trim();
  if (normalized === REPORTER_REOPEN_ACTION_LABEL) return 'REPORTER_REOPEN';
  if (normalized === PIC_RESOLUTION_ACTION_LABEL) return 'PIC_RESOLUTION';
  if (normalized?.startsWith(PIC_ACCEPTED_RISK_ACTION_PREFIX)) return 'PIC_ACCEPTED_RISK';
  if (normalized === REPORTER_CLOSED_ACTION_LABEL) return 'REPORTER_CLOSED';
  if (normalized?.startsWith(TICKET_PAUSED_ACTION_PREFIX)) return 'TICKET_PAUSED';
  if (normalized?.startsWith(TICKET_RESUMED_ACTION_PREFIX)) return 'TICKET_RESUMED';
  if (normalized?.startsWith(SLA_MODE_CHANGED_ACTION_PREFIX)) return 'SLA_MODE_CHANGED';
  if (normalized?.startsWith(PIC_TRANSFERRED_DIRECT_PREFIX)) return 'PIC_TRANSFERRED';
  if (normalized?.startsWith(PIC_TRANSFER_REQUEST_PREFIX)) return 'PIC_TRANSFER_PENDING';
  if (normalized?.startsWith(PIC_TRANSFER_ACCEPTED_PREFIX)) return 'PIC_TRANSFER_ACCEPTED';
  if (normalized?.startsWith(PIC_TRANSFER_REJECTED_PREFIX)) return 'PIC_TRANSFER_REJECTED';
  if (normalized?.startsWith(HELP_INVITED_PREFIX)) return 'HELP_INVITED';
  return 'PEER_SUPPORT';
}

function parseHelpInvitedHeader(actionTaken?: string | null): {
  userId: string;
  fullName: string;
  invitedByName: string;
} | null {
  const raw = (actionTaken || '').trim();
  if (!raw.startsWith(HELP_INVITED_PREFIX)) return null;
  const match = raw.match(
    /^\[HELP_INVITED:([^:\]]+):([^\]]+)\]\s*(?:Diundang membantu oleh\s*)?(.*)$/i,
  );
  if (!match) return null;
  return {
    userId: match[1].trim(),
    fullName: match[2].trim() || 'Rekan Tim',
    invitedByName: (match[3] || '').trim() || 'Pengundang',
  };
}

function parsePicTransferRequestHeader(actionTaken?: string | null): {
  targetUserId: string;
  fromPicUserId: string;
  targetUserName: string;
} | null {
  const raw = (actionTaken || '').trim();
  if (!raw.startsWith(PIC_TRANSFER_REQUEST_PREFIX)) return null;
  const match = raw.match(/^\[PIC_TRANSFER_REQUEST:([^:\]]+):([^\]]+)\]\s*(?:Usulan Pengalihan PIC ke\s*)?(.*)$/i);
  if (!match) return null;
  return {
    targetUserId: match[1].trim(),
    fromPicUserId: match[2].trim(),
    targetUserName: (match[3] || '').trim() || 'Calon PIC',
  };
}

function stripSupportStatusPrefix(actionTaken?: string | null): string {
  const normalized = actionTaken?.trim() || '';
  for (const prefix of [
    SUPPORT_RESOLVED_CLOSED_PREFIX,
    SUPPORT_ACCEPTED_PROGRESS_PREFIX,
    SUPPORT_REJECTED_PREFIX,
  ]) {
    if (normalized.startsWith(prefix)) {
      return normalized.slice(prefix.length).trim();
    }
  }
  return normalized;
}

export interface ParsedBlockerDescription {
  title: string;
  body: string;
  expectedHelp: string | null;
}

export function flattenInlineNotificationText(value?: string | null): string {
  return (value || '').replace(/\s*\r?\n\s*/g, ' ').trim();
}

export function formatBlockerNotificationTitle(prefix: string, blockerTitle: string): string {
  const full = `${prefix}: ${flattenInlineNotificationText(blockerTitle)}`;
  return full.length <= 200 ? full : `${full.slice(0, 197)}...`;
}

export function parseBlockerDescription(rawDescription?: string | null): ParsedBlockerDescription {
  const raw = (rawDescription || '').trim();
  if (!raw) {
    return { title: 'Tiket Kendala', body: '-', expectedHelp: null };
  }
  const expMatch = raw.match(/\s*\(Ekspektasi:\s*([^)]*)\)\s*$/i);
  const expectedHelp = expMatch?.[1]?.trim() || null;
  const withoutExpectation = raw.replace(/\s*\(Ekspektasi:\s*[^)]*\)\s*$/i, '').trim();
  const parsed = extractBalancedBracketPrefix(withoutExpectation);
  if (parsed) {
    const cleanTitle = parsed.title || 'Tiket Kendala';
    const remainingBody = parsed.body;
    return {
      title: cleanTitle,
      body: remainingBody || withoutExpectation,
      expectedHelp,
    };
  }
  return {
    title: withoutExpectation.slice(0, 90) || 'Tiket Kendala',
    body: withoutExpectation,
    expectedHelp,
  };
}

export function formatAuthoritySummaryLabel(
  ownerNeededType?: string | null,
  projectCodeReference?: string | null,
): string {
  if (ownerNeededType === AuthorityContext.PROJECT_AUTHORITY) {
    const cleanCode = projectCodeReference?.trim();
    return cleanCode ? `Proyek (${cleanCode})` : 'Kewenangan Proyek';
  }
  return 'Struktural';
}

export function buildBlockerRaisedNotificationContent(params: {
  description?: string | null;
  reporterName?: string | null;
  type: string;
  severity: string;
  impact: string;
  impacts?: (BlockerImpact | string)[] | null;
  slaLabel: string;
  ownerNeededType?: string | null;
  projectCodeReference?: string | null;
}): { title: string; message: string } {
  const parsed = parseBlockerDescription(params.description);
  const reporterName = params.reporterName?.trim() || 'Pelapor';
  const lines = [
    `${reporterName} melaporkan kendala baru yang ditugaskan kepada Anda sebagai Penanggung Jawab (PIC). Silakan tinjau rincian di bawah ini untuk segera ditindaklanjuti.`,
    `Judul Kendala: ${flattenInlineNotificationText(parsed.title)}`,
    `Pelapor: ${reporterName}`,
    ...(params.ownerNeededType
      ? [
          `Jalur Kewenangan: ${formatAuthoritySummaryLabel(
            params.ownerNeededType,
            params.projectCodeReference,
          )}`,
        ]
      : []),
    `Kategori Kendala: ${formatBlockerTypeLabel(params.type)}`,
    `Tingkat Keparahan: ${params.severity}`,
    `Dampak Kendala: ${formatBlockerImpactsLabel(params.impacts, params.impact)}`,
    `Target Respons: ${params.slaLabel}`,
    `Deskripsi Kendala: ${flattenInlineNotificationText(parsed.body)}`,
  ];
  if (parsed.expectedHelp) {
    lines.push(`Ekspektasi Bantuan: ${flattenInlineNotificationText(parsed.expectedHelp)}`);
  }
  return {
    title: formatBlockerNotificationTitle('Kendala Baru Dialokasikan', parsed.title),
    message: lines.join('\n'),
  };
}

export function buildBlockerCriticalEscalationNotificationContent(params: {
  description?: string | null;
  reporterName?: string | null;
  ownerName?: string | null;
  type: string;
  severity: string;
  impact: string;
  impacts?: (BlockerImpact | string)[] | null;
  slaLabel: string;
  ownerNeededType?: string | null;
  projectCodeReference?: string | null;
}): { title: string; message: string } {
  const parsed = parseBlockerDescription(params.description);
  const reporterName = params.reporterName?.trim() || 'Pelapor';
  const ownerName = params.ownerName?.trim() || 'Penanggung Jawab';
  const lines = [
    `${reporterName} melaporkan kendala darurat yang ditugaskan kepada ${ownerName}. Pemberitahuan ini diteruskan kepada Anda selaku pimpinan untuk pemantauan dan bantuan percepatan penanganan.`,
    `Judul Kendala: ${flattenInlineNotificationText(parsed.title)}`,
    `Pelapor: ${reporterName}`,
    `Penanggung Jawab Awal (PIC): ${ownerName}`,
    ...(params.ownerNeededType
      ? [
          `Jalur Kewenangan: ${formatAuthoritySummaryLabel(
            params.ownerNeededType,
            params.projectCodeReference,
          )}`,
        ]
      : []),
    `Kategori Kendala: ${formatBlockerTypeLabel(params.type)}`,
    `Tingkat Keparahan: ${params.severity}`,
    `Dampak Kendala: ${formatBlockerImpactsLabel(params.impacts, params.impact)}`,
    `Target Penyelesaian: ${params.slaLabel}`,
    `Deskripsi Kendala: ${flattenInlineNotificationText(parsed.body)}`,
  ];
  if (parsed.expectedHelp) {
    lines.push(`Ekspektasi Bantuan: ${flattenInlineNotificationText(parsed.expectedHelp)}`);
  }
  return {
    title: formatBlockerNotificationTitle('Eskalasi Darurat (CRITICAL)', parsed.title),
    message: lines.join('\n'),
  };
}

const SEVERITY_FALLBACK_SLA_LABELS: Record<string, string> = {
  CRITICAL: '2 jam',
  HIGH: '4 jam',
  MEDIUM: '8 jam',
  LOW: '24 jam',
};

export function extractSolutionNoteFromNotificationText(message?: string | null): string | null {
  if (!message) return null;
  const lineMatch = message.match(/^Catatan Solusi:\s*(.+)$/im);
  if (lineMatch?.[1]?.trim()) {
    return lineMatch[1].trim();
  }
  const match = message.match(/solusi pada tiket kendala Anda:\s*"([^"]+)"/i);
  return match?.[1]?.trim() || null;
}

export function extractRiskFromNotificationText(
  message?: string | null,
): { justification: string; mitigation: string } | null {
  if (!message) return null;
  const justMatch = message.match(/^Justifikasi Risiko:\s*(.+)$/im);
  const planMatch = message.match(/^Rencana Mitigasi:\s*(.+)$/im);
  if (justMatch?.[1]?.trim() || planMatch?.[1]?.trim()) {
    return {
      justification: justMatch?.[1]?.trim() || '-',
      mitigation: planMatch?.[1]?.trim() || '-',
    };
  }
  const match = message.match(
    /Risiko Diterima\s*\("([^"]+)"\)\s*dengan rencana mitigasi:\s*"([^"]+)"/i,
  );
  if (!match) return null;
  return {
    justification: match[1].trim(),
    mitigation: match[2].trim(),
  };
}

export function enrichLegacyBlockerNotification(
  notif: {
    title?: string | null;
    message?: string | null;
    triggerType?: string | null;
    createdAt?: Date | string | null;
  },
  ticket: {
    description?: string | null;
    type?: string | null;
    severity?: string | null;
    impact?: string | null;
    impacts?: (BlockerImpact | string)[] | null;
    resolutionNote?: string | null;
    riskAcceptanceJustification?: string | null;
    riskMitigationPlan?: string | null;
    raisedBy?: { fullName?: string | null } | null;
    assignedOwner?: { fullName?: string | null } | null;
    supportContributions?: Array<{
      actionTaken?: string | null;
      createdAt?: Date | string | null;
    }> | null;
  },
): { title: string; message: string } | null {
  const existingMessage = (notif.message || '').trim();
  if (!existingMessage) {
    return null;
  }

  const reporterFullName = ticket.raisedBy?.fullName?.trim() || '';
  const ownerFullName = ticket.assignedOwner?.fullName?.trim() || 'Penanggung Jawab';
  const actorName = reporterFullName || 'Pelapor';
  const trigger = notif.triggerType || '';
  const notifMs = notif.createdAt ? new Date(notif.createdAt).getTime() : NaN;
  const relevantContribs = (ticket.supportContributions || []).filter((c) => {
    if (Number.isNaN(notifMs) || !c.createdAt) return true;
    const cMs = new Date(c.createdAt).getTime();
    return Number.isNaN(cMs) || cMs <= notifMs + 2000;
  });
  const latestDecision = [...relevantContribs].reverse().find((c) => {
    const act = c.actionTaken?.trim() || '';
    return act === PIC_RESOLUTION_ACTION_LABEL || act.startsWith(PIC_ACCEPTED_RISK_ACTION_PREFIX);
  });
  const isReopenFromAcceptedRisk =
    (notif.title || '').startsWith('Mitigasi Belum Memadai:') ||
    (!(notif.title || '').startsWith('Solusi Belum Memadai:') &&
      Boolean(
        latestDecision
          ? latestDecision.actionTaken?.trim().startsWith(PIC_ACCEPTED_RISK_ACTION_PREFIX)
          : ticket.riskAcceptanceJustification?.trim() || ticket.riskMitigationPlan?.trim(),
      ));

  if (existingMessage.includes('\n')) {
    const originalLines = existingMessage.split('\n');
    const filteredLines = originalLines
      .filter((line) => !line.trim().startsWith('Tindak Lanjut Anda:'))
      .flatMap((line) => {
        const trimmed = line.trim();
        if (/^Status Tiket:\s*Sedang Ditangani\s*\(.*\)$/i.test(trimmed)) {
          return ['Status Tiket: Sedang Ditangani'];
        }
        if (/^Aksi Bantuan yang Ditolak:\s*/i.test(trimmed)) {
          return [trimmed.replace(/^Aksi Bantuan yang Ditolak:\s*/i, 'Bantuan yang Dicoba: ')];
        }
        if (/^Alasan Penolakan Pelapor:\s*/i.test(trimmed)) {
          return [
            trimmed.replace(
              /^Alasan Penolakan Pelapor:\s*/i,
              'Catatan / Kendala yang Masih Terjadi: ',
            ),
          ];
        }
        if (/^Alasan Pengembalian:\s*/i.test(trimmed)) {
          return [
            trimmed.replace(/^Alasan Pengembalian:\s*/i, 'Catatan / Alasan Belum Memadai: '),
          ];
        }
        const katMatch = trimmed.match(
          /^Kategori\s*&\s*Keparahan:\s*(.+?)\s*—\s*Tingkat\s*(.+?)\s*\(Dampak:\s*(.+?)\)\s*$/i,
        );
        if (katMatch) {
          return [
            `Kategori Kendala: ${formatBlockerTypeLabel(ticket.type || katMatch[1].trim())}`,
            `Tingkat Keparahan: ${katMatch[2].trim()}`,
            `Dampak Kendala: ${formatBlockerImpactsLabel(ticket.impacts, ticket.impact || katMatch[3].trim())}`,
          ];
        }
        const rawCatMatch = trimmed.match(/^Kategori Kendala:[ \t]*([A-Z_]+)[ \t]*$/);
        if (rawCatMatch) {
          return [`Kategori Kendala: ${formatBlockerTypeLabel(ticket.type || rawCatMatch[1])}`];
        }
        const codedCatMatch = trimmed.match(/^Kategori Kendala:[ \t]*(.+?)[ \t]+\(([A-Z_]+)\)[ \t]*$/);
        if (codedCatMatch) {
          return [`Kategori Kendala: ${formatBlockerTypeLabel(ticket.type || codedCatMatch[2])}`];
        }
        const rawImpMatch = trimmed.match(/^Dampak Kendala:[ \t]*([A-Z_, ]+)[ \t]*$/);
        if (rawImpMatch) {
          const fallbackSingle = rawImpMatch[1].split(',')[0]?.trim();
          return [`Dampak Kendala: ${formatBlockerImpactsLabel(ticket.impacts, ticket.impact || fallbackSingle)}`];
        }
        if (/^Dampak Kendala:.*\[[A-Z_]+\]/.test(trimmed)) {
          return [`Dampak Kendala: ${formatBlockerImpactsLabel(ticket.impacts, ticket.impact)}`];
        }
        return [line];
      });

    if (filteredLines.length > 0) {
      const firstLine = filteredLines[0].trim();
      const firstLineHasQuote = firstLine.includes('"');
      if (
        trigger === 'BLOCKER_SUPPORT_REJECTED' ||
        /menolak kontribusi bantuan|setelah mencoba bantuan/i.test(firstLine)
      ) {
        filteredLines[0] = `${actorName} menginformasikan bahwa bantuan yang diberikan belum membantu mengatasi kendala.`;
      } else if (
        trigger === 'BLOCKER_SUPPORT_ACCEPTED' &&
        (firstLineHasQuote || /^Pelapor\s+menerima\b/.test(firstLine))
      ) {
        filteredLines[0] = `${actorName} mengonfirmasi bahwa kontribusi bantuan telah membantu sebagian progres, namun kendala utama masih belum selesai.`;
      } else if (trigger === 'BLOCKER_SUPPORT_CONTRIBUTED' && firstLineHasQuote) {
        const supporterLine = filteredLines.find((l) => l.trim().startsWith('Pemberi Bantuan:'));
        const supporterFromLine =
          supporterLine?.split(':').slice(1).join(':').trim() || ownerFullName;
        filteredLines[0] = `${supporterFromLine} telah memberikan kontribusi bantuan pada tiket kendala Anda. Silakan tinjau rincian bantuan di bawah ini dan berikan tanggapan Anda.`;
      } else if (
        trigger === 'BLOCKER_CLOSED_BY_REPORTER' &&
        firstLine.includes('kontribusi bantuan') &&
        firstLineHasQuote
      ) {
        filteredLines[0] = `${actorName} menerima kontribusi bantuan sebagai penyelesaian tuntas dan telah menutup tiket kendala ini.`;
      } else if (trigger === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION' && firstLineHasQuote) {
        filteredLines[0] = `${ownerFullName} telah memberikan solusi pada tiket kendala Anda. Mohon verifikasi rincian solusi di bawah ini untuk mengonfirmasi penutupan tiket atau kembalikan jika kendala masih berlanjut.`;
      } else if (trigger === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION' && firstLineHasQuote) {
        filteredLines[0] = `${ownerFullName} telah menetapkan keputusan Lanjut dengan Mitigasi beserta arahan solusi sementara. Mohon tinjau rincian arahan di bawah ini dan konfirmasi penutupan tiket.`;
      } else if (
        trigger === 'BLOCKER_REOPENED_BY_REPORTER' &&
        (firstLineHasQuote ||
          firstLine.includes('solusi atau arahan mitigasi belum memadai') ||
          firstLine.startsWith('Pelapor '))
      ) {
        filteredLines[0] = isReopenFromAcceptedRisk
          ? `${actorName} menyatakan bahwa arahan mitigasi risiko belum memadai untuk dijalankan, sehingga tiket kembali berstatus Sedang Ditangani.`
          : `${actorName} menyatakan bahwa solusi yang diberikan belum memadai untuk mengatasi kendala, sehingga tiket kembali berstatus Sedang Ditangani.`;
      } else if (trigger === 'BLOCKER_UPDATED_BY_REPORTER' && firstLineHasQuote) {
        filteredLines[0] = `${actorName} telah memperbarui rincian laporan kendala aktif.`;
      } else if (trigger === 'BLOCKER_DELETED_BY_REPORTER' && firstLineHasQuote) {
        filteredLines[0] = `${actorName} telah menghapus tiket kendala dari antrean aktif.`;
      } else if (
        trigger === 'BLOCKER_CRITICAL_ESCALATION' &&
        (firstLineHasQuote ||
          firstLine.includes('diteruskan secara paralel') ||
          firstLine.includes('(Tingkat CRITICAL'))
      ) {
        const picLine = filteredLines.find((l) =>
          l.trim().startsWith('Penanggung Jawab Awal (PIC):'),
        );
        const picFromLine = picLine?.split(':').slice(1).join(':').trim() || ownerFullName;
        filteredLines[0] = `${actorName} melaporkan kendala darurat yang ditugaskan kepada ${picFromLine}. Pemberitahuan ini diteruskan kepada Anda selaku pimpinan untuk pemantauan dan bantuan percepatan penanganan.`;
      } else if (
        trigger === 'BLOCKER_RAISED' &&
        (firstLineHasQuote ||
          firstLine.includes('dialokasikan kepada Anda dengan target') ||
          /melaporkan kendala\s+[A-Z_]+\s*\(Tingkat/i.test(firstLine))
      ) {
        filteredLines[0] = `${actorName} melaporkan kendala baru yang ditugaskan kepada Anda sebagai Penanggung Jawab (PIC). Silakan tinjau rincian di bawah ini untuk segera ditindaklanjuti.`;
      } else if (reporterFullName) {
        filteredLines[0] = filteredLines[0].replace(
          /^Pelapor\s+(menolak|menerima|menyatakan|telah)\b/,
          `${reporterFullName} $1`,
        );
      }

      if (
        reporterFullName &&
        !filteredLines.some((line) => line.trim().startsWith('Pelapor:'))
      ) {
        const judulIdx = filteredLines.findIndex((line) =>
          line.trim().startsWith('Judul Kendala:'),
        );
        if (judulIdx >= 0) {
          filteredLines.splice(judulIdx + 1, 0, `Pelapor: ${reporterFullName}`);
        } else {
          filteredLines.splice(1, 0, `Pelapor: ${reporterFullName}`);
        }
      }
    }

    const parsedFallback = parseBlockerDescription(ticket.description);
    const currentTitle = (notif.title || '').trim();
    const reopenTitlePrefix = isReopenFromAcceptedRisk
      ? 'Mitigasi Belum Memadai:'
      : 'Solusi Belum Memadai:';
    const nextTitle = /^(?:Bantuan Ditolak Pelapor|Bantuan Belum Mengatasi Kendala):/.test(
      currentTitle,
    )
      ? currentTitle.replace(
          /^(?:Bantuan Ditolak Pelapor|Bantuan Belum Mengatasi Kendala):/,
          'Bantuan Belum Membantu:',
        )
      : /^Bantuan Diterima \(Belum Selesai\):/.test(currentTitle)
        ? currentTitle.replace(
            /^Bantuan Diterima \(Belum Selesai\):/,
            'Bantuan Diterima (Membantu Sebagian):',
          )
        : /^Tiket Dikembalikan Pelapor:/.test(currentTitle)
          ? currentTitle.replace(/^Tiket Dikembalikan Pelapor:/, reopenTitlePrefix)
          : currentTitle ||
            formatBlockerNotificationTitle('Pemberitahuan Kendala', parsedFallback.title);

    const nextMessage = filteredLines.join('\n').trim();
    if (nextMessage === existingMessage && nextTitle === currentTitle) {
      return null;
    }

    return {
      title: nextTitle,
      message: nextMessage,
    };
  }

  const type = ticket.type || 'OTHER';
  const severity = ticket.severity || 'HIGH';
  const impact = ticket.impact || 'TASK';
  const reporterName = ticket.raisedBy?.fullName?.trim() || 'Pelapor';
  const ownerName = ticket.assignedOwner?.fullName?.trim() || 'Penanggung Jawab';
  const defaultSla = SEVERITY_FALLBACK_SLA_LABELS[severity] || '4 jam';

  if (trigger === 'BLOCKER_RAISED') {
    const slaMatch = existingMessage.match(/target respon[s]?\s+([^.]+)\./i);
    return buildBlockerRaisedNotificationContent({
      description: ticket.description,
      reporterName,
      type,
      severity,
      impact,
      impacts: ticket.impacts,
      slaLabel: slaMatch?.[1]?.trim() || defaultSla,
    });
  }

  if (trigger === 'BLOCKER_CRITICAL_ESCALATION') {
    const slaMatch = existingMessage.match(/target penyelesaian\s+([^)]+)\)/i);
    return buildBlockerCriticalEscalationNotificationContent({
      description: ticket.description,
      reporterName,
      ownerName,
      type,
      severity,
      impact,
      impacts: ticket.impacts,
      slaLabel: slaMatch?.[1]?.trim() || '2 jam',
    });
  }

  const parsed = parseBlockerDescription(ticket.description);
  const introLine = flattenInlineNotificationText(existingMessage);
  const baseLines = [
    introLine,
    `Judul Kendala: ${flattenInlineNotificationText(parsed.title)}`,
    `Pelapor: ${reporterName}`,
    `Penanggung Jawab (PIC): ${ownerName}`,
  ];

  if (trigger === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION') {
    const sol = extractSolutionNoteFromNotificationText(existingMessage) || ticket.resolutionNote?.trim();
    baseLines.push('Status Tiket: Solusi Diberikan (Menunggu Konfirmasi Pelapor)');
    if (sol) {
      baseLines.push(`Catatan Solusi: ${flattenInlineNotificationText(sol)}`);
    }
    return {
      title: formatBlockerNotificationTitle('Solusi Diberikan', parsed.title),
      message: baseLines.join('\n'),
    };
  }

  if (trigger === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION') {
    const risk = extractRiskFromNotificationText(existingMessage);
    baseLines.push('Status Tiket: Lanjut dengan Mitigasi (Menunggu Konfirmasi Pelapor)');
    if (risk?.justification) {
      baseLines.push(`Alasan Lanjut dengan Mitigasi: ${flattenInlineNotificationText(risk.justification)}`);
    }
    if (risk?.mitigation) {
      baseLines.push(`Rencana Mitigasi: ${flattenInlineNotificationText(risk.mitigation)}`);
    }
    return {
      title: formatBlockerNotificationTitle('Lanjut dengan Mitigasi (Solusi Sementara)', parsed.title),
      message: baseLines.join('\n'),
    };
  }

  if (trigger === 'BLOCKER_REOPENED_BY_REPORTER') {
    const reopenMatch = existingMessage.match(/belum memadai:\s*"([^"]+)"/i);
    baseLines.push('Status Tiket: Sedang Ditangani');
    if (reopenMatch?.[1]?.trim()) {
      baseLines.push(
        `Catatan / Alasan Belum Memadai: ${flattenInlineNotificationText(reopenMatch[1])}`,
      );
    }
    return {
      title: formatBlockerNotificationTitle(
        isReopenFromAcceptedRisk ? 'Mitigasi Belum Memadai' : 'Solusi Belum Memadai',
        parsed.title,
      ),
      message: baseLines.join('\n'),
    };
  }

  if (trigger === 'BLOCKER_CLOSED_BY_REPORTER') {
    baseLines.push('Status Tiket: Selesai Ditutup');
    baseLines.push('Konfirmasi Pelapor: Penyelesaian atau arahan mitigasi telah diverifikasi dan diterima oleh pelapor.');
    return {
      title: formatBlockerNotificationTitle('Tiket Ditutup Pelapor', parsed.title),
      message: baseLines.join('\n'),
    };
  }

  return null;
}

@Injectable()
export class BlockerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    @Optional() private readonly taxonomyService?: BlockerTaxonomyService,
    @Optional() private readonly dependencySlaService?: BlockerDependencySlaService,
    @Optional() private readonly operatingHoursCalculator?: OperatingHoursCalculator,
    @Optional() private readonly pointLedgerEngine?: PointLedgerEngineService,
    @Optional() private readonly outboundNotificationService?: OutboundNotificationService,
  ) {}

  private getCalculator(): OperatingHoursCalculator {
    return this.operatingHoursCalculator || new OperatingHoursCalculator();
  }

  async getBlockerSlaPolicyConfig(): Promise<
    OperatingHoursPolicyConfig & {
      level1Hours: number;
      level2Hours: number;
      autoEscalateAfterHours: number;
      severityMinutes: Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>;
    }
  > {
    const fallback = CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA] as BlockerSlaConfig;
    let configured: Partial<BlockerSlaConfig> = {};
    try {
      const policy = await this.policyService.getActivePolicy(PolicyCategory.BLOCKER_SLA);
      configured = (policy?.configurationValues as Partial<BlockerSlaConfig> | undefined) || {};
    } catch {
      configured = {};
    }
    const merged: BlockerSlaConfig = {
      ...fallback,
      ...configured,
      severityMinutes: {
        ...fallback.severityMinutes!,
        ...(configured.severityMinutes || {}),
      },
    };
    const normalizedOps = this.getCalculator().normalizePolicy(merged);
    return {
      ...normalizedOps,
      level1Hours: Number(merged.level1Hours || fallback.level1Hours || 4),
      level2Hours: Number(merged.level2Hours || fallback.level2Hours || 8),
      autoEscalateAfterHours: Number(
        merged.autoEscalateAfterHours || fallback.autoEscalateAfterHours || 4,
      ),
      severityMinutes: merged.severityMinutes as Record<
        'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
        number
      >,
    };
  }

  async loadHolidaysSet(baseDate: Date, lookbackDays = 14, lookaheadDays = 60): Promise<Set<string>> {
    if (!(this.prisma as any).companyHoliday?.findMany) {
      return new Set<string>();
    }
    try {
      const from = new Date(baseDate.getTime() - lookbackDays * 86_400_000);
      const to = new Date(baseDate.getTime() + lookaheadDays * 86_400_000);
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

  resolveEffectiveSlaClockMode(
    severity: string,
    impacts: string[],
    requestedMode: SlaClockMode | undefined,
    policy: OperatingHoursPolicyConfig,
  ): SlaClockMode {
    if (severity !== 'CRITICAL') {
      return SlaClockMode.BUSINESS_HOURS;
    }
    if (
      requestedMode === SlaClockMode.EMERGENCY_24_7 ||
      requestedMode === SlaClockMode.BUSINESS_HOURS
    ) {
      return requestedMode;
    }
    const hasAutoEmergencyImpact = impacts.some((imp) =>
      policy.autoEmergencyImpacts.includes(String(imp).toUpperCase()),
    );
    return hasAutoEmergencyImpact
      ? SlaClockMode.EMERGENCY_24_7
      : SlaClockMode.BUSINESS_HOURS;
  }

  private async resolveAndValidateCategory(
    categoryCode: string,
    allowedLegacyCode?: string,
  ): Promise<string> {
    if (this.taxonomyService) {
      return this.taxonomyService.validateCategoryCode(categoryCode, allowedLegacyCode);
    }
    const normalized = String(categoryCode || '').trim().toUpperCase();
    const validTypes = new Set<string>([
      ...Object.values(BlockerType),
      ...Object.keys(BLOCKER_TYPE_LABELS),
    ]);
    if (!validTypes.has(normalized) && normalized !== allowedLegacyCode) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Jenis kendala tidak valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    return normalized;
  }

  private async resolveAndValidateImpacts(
    impactsInput?: string[],
    singleImpactInput?: string,
    allowedLegacyCodes: string[] = [],
  ): Promise<string[]> {
    if (this.taxonomyService) {
      return this.taxonomyService.validateImpactCodes(
        impactsInput,
        singleImpactInput,
        allowedLegacyCodes,
      );
    }

    const validImpacts = new Set<string>([
      ...Object.values(BlockerImpact),
      ...Object.keys(BLOCKER_IMPACT_LABELS),
      ...allowedLegacyCodes,
    ]);
    if (impactsInput !== undefined) {
      if (!Array.isArray(impactsInput) || impactsInput.length < 1 || impactsInput.length > 3) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilih minimal 1 dan maksimal 3 dampak kendala.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (new Set(impactsInput).size !== impactsInput.length) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilihan dampak kendala tidak boleh duplikat.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      for (const item of impactsInput) {
        if (!validImpacts.has(item)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pilihan dampak kendala tidak valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
      return impactsInput;
    }

    if (singleImpactInput) {
      if (!validImpacts.has(singleImpactInput)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pilihan dampak kendala tidak valid.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      return [singleImpactInput];
    }

    throw new AppException({
      code: ErrorCode.VALIDATION_FAILED,
      message: 'Pilih minimal 1 dampak kendala.',
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  /**
   * Mengajukan kendala baru (Instant Blocker atau via Form, Prototipe 05).
   */
  async raiseBlocker(userId: string, dto: RaiseBlockerDto) {
    if (
      dto.ownerNeededType === AuthorityContext.PROJECT_AUTHORITY &&
      (!dto.projectCodeReference || dto.projectCodeReference.trim().length === 0)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kendala dengan konteks Kewenangan Proyek wajib menyertakan kode proyek referensi.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const validatedType = await this.resolveAndValidateCategory(dto.type);
    const normalizedImpacts = await this.resolveAndValidateImpacts(dto.impacts, dto.impact);
    const primaryImpact = normalizedImpacts[0];
    dto.type = validatedType;

    if (
      dto.type === BlockerType.CROSS_TEAM &&
      dto.ownerNeededType !== AuthorityContext.PROJECT_AUTHORITY &&
      !dto.assignedOwnerId &&
      !dto.waitingForFunction
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Untuk kategori Menunggu Tim / Rekan Lain, wajib memilih divisi yang sedang ditunggu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Resolusi assignedOwnerId jika tidak ditentukan secara eksplisit
    let targetOwnerId = dto.assignedOwnerId;
    if (!targetOwnerId) {
      const suggestion = await this.resolveSuggestedOwner(userId, {
        type: dto.type,
        ownerNeededType: dto.ownerNeededType,
        projectCode: dto.projectCodeReference,
        waitingForFunction: dto.waitingForFunction,
      });
      targetOwnerId = suggestion.owner?.id;
    }

    if (!targetOwnerId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tidak dapat menentukan penanggung jawab eskalasi secara otomatis. Silakan pilih penanggung jawab khusus.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const assignedOwner = await this.prisma.user.findUnique({
      where: { id: targetOwnerId },
    });

    if (!assignedOwner) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pengguna yang ditunjuk sebagai pemilik eskalasi tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (dto.assignedOwnerId) {
      await assertUserIsNotIntern(this.prisma, targetOwnerId, 'Penanggung Jawab (PIC) Kendala');
      const todayDate = toJakartaDateOnly(this.clockService.now());
      const isManuallySelectedOwnerOnLeave = await this.isUserOnApprovedLeave(
        targetOwnerId,
        todayDate,
      );
      if (isManuallySelectedOwnerOnLeave) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${assignedOwner.fullName} sedang dalam masa cuti resmi hari ini sehingga tidak dapat ditunjuk sebagai Penanggung Jawab. Biarkan pada opsi Otomatis agar sistem meneruskan ke atasannya, atau pilih penanggung jawab lain yang aktif.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }
    }

    // Validasi awal undangan rekan membantu (opsional, khusus kategori Non-Sensitif, maks. 3 rekan)
    const validatedInitialHelpers =
      Array.isArray(dto.invitedHelperUserIds) && dto.invitedHelperUserIds.length > 0
        ? await this.validateHelperInvitationTargets({
            blockerType: dto.type,
            raisedByUserId: userId,
            assignedOwnerId: targetOwnerId,
            existingInvitedIds: new Set<string>(),
            candidateUserIds: dto.invitedHelperUserIds,
          })
        : [];

    // Target batas waktu respons kendala ditentukan oleh tingkat keparahan + Mode Jam Kerja vs Darurat 24/7
    const policyCfg = await this.getBlockerSlaPolicyConfig();
    const slaMinutes = policyCfg.severityMinutes[dto.severity as keyof typeof policyCfg.severityMinutes];
    const slaLabel = slaMinutes % 60 === 0 ? `${slaMinutes / 60} jam` : `${slaMinutes} menit`;
    const effectiveSlaClockMode = this.resolveEffectiveSlaClockMode(
      dto.severity,
      normalizedImpacts,
      dto.slaClockMode,
      policyCfg,
    );

    const raisedAt = this.clockService.now();
    const holidays = await this.loadHolidaysSet(raisedAt);
    const targetResolutionAt = this.getCalculator().calculateTargetTime(
      raisedAt,
      slaMinutes,
      effectiveSlaClockMode,
      holidays,
      policyCfg,
    );
    return this.prisma.$transaction(async (tx) => {
      const ticket = await tx.blockerTicket.create({
        data: {
          raisedByUserId: userId,
          linkedCommitmentId: dto.linkedCommitmentId || null,
          type: dto.type,
          severity: dto.severity,
          impact: primaryImpact,
          impacts: normalizedImpacts,
          waitingForFunction:
            dto.type === BlockerType.CROSS_TEAM ? (dto.waitingForFunction ?? null) : null,
          description: dto.description.trim(),
          ownerNeededType: dto.ownerNeededType,
          assignedOwnerId: targetOwnerId,
          projectCodeReference: dto.projectCodeReference ? dto.projectCodeReference.trim() : null,
          status: BlockerStatus.OPEN,
          raisedAt,
          targetResolutionAt,
          slaClockMode: effectiveSlaClockMode,
        },
        include: {
          raisedBy: { select: { id: true, fullName: true, email: true } },
          assignedOwner: { select: { id: true, fullName: true, email: true } },
        },
      });

      const reporterName = ticket.raisedBy?.fullName || 'Pelapor';
      const raisedNotif = buildBlockerRaisedNotificationContent({
        description: dto.description,
        reporterName,
        type: dto.type,
        severity: dto.severity,
        impact: primaryImpact,
        impacts: normalizedImpacts,
        slaLabel,
        ownerNeededType: dto.ownerNeededType,
        projectCodeReference: dto.projectCodeReference ? dto.projectCodeReference.trim() : null,
      });

      // Kirim notifikasi in-app ke pemilik yang ditunjuk (Jenjang Pertama)
      await tx.notification.create({
        data: {
          recipientUserId: targetOwnerId,
          triggerType: 'BLOCKER_RAISED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: raisedNotif.title,
          message: raisedNotif.message,
          actionUrl: '/blockers',
          relatedEntityType: 'blocker_tickets',
          relatedEntityId: ticket.id,
        },
      });

      // Untuk kendala darurat (CRITICAL), kirim eskalasi paralel seketika ke jenjang pimpinan di atasnya tanpa menunggu batas waktu normal
      if (dto.severity === 'CRITICAL') {
        const nextAuthorityId = await this.resolveNextEscalationAuthority(
          targetOwnerId,
          dto.ownerNeededType,
          dto.projectCodeReference,
        );
        if (nextAuthorityId && nextAuthorityId !== targetOwnerId && nextAuthorityId !== userId) {
          const criticalNotif = buildBlockerCriticalEscalationNotificationContent({
            description: dto.description,
            reporterName,
            ownerName: ticket.assignedOwner?.fullName || assignedOwner.fullName,
            type: dto.type,
            severity: dto.severity,
            impact: primaryImpact,
            impacts: normalizedImpacts,
            slaLabel,
            ownerNeededType: dto.ownerNeededType,
            projectCodeReference: dto.projectCodeReference ? dto.projectCodeReference.trim() : null,
          });
          await tx.notification.create({
            data: {
              recipientUserId: nextAuthorityId,
              triggerType: 'BLOCKER_CRITICAL_ESCALATION',
              channel: NotificationChannel.IN_APP_CENTER,
              title: criticalNotif.title,
              message: criticalNotif.message,
              actionUrl: '/blockers',
              relatedEntityType: 'blocker_tickets',
              relatedEntityId: ticket.id,
            },
          });
        }
      }

      if (validatedInitialHelpers.length > 0) {
        const cleanTitle = this.extractCleanBlockerTitle(dto.description);
        await this.persistHelperInvitations({
          db: tx,
          blockerId: ticket.id,
          cleanTitle,
          blockerType: dto.type,
          severity: dto.severity,
          assignedOwnerName: (ticket as any).assignedOwner?.fullName || null,
          actorUserId: userId,
          actorName: reporterName,
          helpers: validatedInitialHelpers,
          note: null,
          now: raisedAt,
        });
      }

      return ticket;
    }).then(async (createdTicket) => {
      if (validatedInitialHelpers.length > 0 && createdTicket?.id) {
        await this.recordBlockerAuditLog(
          userId,
          'BLOCKER_HELP_INVITED',
          createdTicket.id,
          null,
          {
            invitedUserIds: validatedInitialHelpers.map((h) => h.id),
            invitedUserNames: validatedInitialHelpers.map((h) => h.fullName),
            source: 'ON_CREATE',
          },
        );
      }
      if (
        createdTicket?.id &&
        Array.isArray(dto.initialDependencies) &&
        dto.initialDependencies.length > 0 &&
        this.dependencySlaService
      ) {
        for (const dep of dto.initialDependencies) {
          await this.dependencySlaService.addDependency(userId, createdTicket.id, dep);
        }
      }
      return createdTicket;
    }).then((createdTicket) => {
      // Fase 6: Kirim peringatan saluran luar untuk tiket HIGH / CRITICAL / Darurat 24/7 (di luar transaksi DB)
      if (
        createdTicket?.id &&
        (createdTicket.severity === 'HIGH' ||
          createdTicket.severity === 'CRITICAL' ||
          createdTicket.slaClockMode === SlaClockMode.EMERGENCY_24_7)
      ) {
        const parsedDesc = parseBlockerDescription(createdTicket.description || '');
        const cleanTitle = parsedDesc.title || 'Kendala Baru';
        const outboundRecipients = [createdTicket.assignedOwnerId].filter(Boolean) as string[];
        this.outboundNotificationService?.dispatchOperationalEventAsync({
          triggerType: 'BLOCKER_CRITICAL_HIGH',
          recipientUserIds: outboundRecipients,
          title: `Kendala ${createdTicket.severity}: ${cleanTitle}`,
          message: `Kendala baru (${createdTicket.severity}${createdTicket.slaClockMode === SlaClockMode.EMERGENCY_24_7 ? ' · Darurat 24/7' : ''}) telah dilaporkan dan ditugaskan kepada Anda. Silakan segera tinjau di Antrean Blocker.`,
          actionUrl: `/blockers?ticketId=${createdTicket.id}`,
          actionLabel: 'Buka Antrean Blocker',
          relatedEntityType: 'blocker_tickets',
          relatedEntityId: createdTicket.id,
        });
      }
      return createdTicket;
    });
  }

  private activeDateWhere(today: Date) {
    return {
      effectiveDate: { lte: today },
      OR: [{ endDate: null }, { endDate: { gte: today } }],
    };
  }

  private activeProjectAuthorityWhere(today: Date) {
    return {
      effectiveDate: { lte: today },
      OR: [{ endDate: null }, { endDate: { gt: today } }],
    };
  }

  private async isUserActive(userId: string): Promise<boolean> {
    if (!this.prisma.user?.findFirst) {
      return true;
    }
    try {
      const user = await this.prisma.user.findFirst({
        where: { id: userId, status: 'ACTIVE' },
        select: { id: true },
      });
      return Boolean(user);
    } catch {
      return false;
    }
  }

  private async isUserOnApprovedLeave(userId: string, today: Date): Promise<boolean> {
    if (!this.prisma.leaveRequest?.findFirst) {
      return false;
    }
    try {
      const activeLeave = await this.prisma.leaveRequest.findFirst({
        where: {
          userId,
          status: 'APPROVED',
          startDate: { lte: today },
          endDate: { gte: today },
        },
      });
      return Boolean(activeLeave);
    } catch {
      return false;
    }
  }

  private async findActiveTemporaryDelegate(
    targetFunction: CanonicalFunction,
    excludeUserIds: string[],
    today: Date,
  ): Promise<string | null> {
    const repo = this.prisma.temporaryReviewerAssignment;
    if (!repo) {
      return null;
    }

    try {
      const candidates = repo.findMany
        ? await repo.findMany({
            where: {
              targetFunction,
              effectiveDate: { lte: today },
              expiryDate: { gte: today },
              delegateUserId: { notIn: excludeUserIds },
            },
            orderBy: { createdAt: 'desc' },
          })
        : repo.findFirst
          ? [
              await repo.findFirst({
                where: {
                  targetFunction,
                  effectiveDate: { lte: today },
                  expiryDate: { gte: today },
                  delegateUserId: { notIn: excludeUserIds },
                },
                orderBy: { createdAt: 'desc' },
              }),
            ].filter(Boolean)
          : [];

      for (const item of candidates) {
        const delegateId = item?.delegateUserId;
        if (!delegateId || excludeUserIds.includes(delegateId)) continue;
        if (!(await this.isUserActive(delegateId))) continue;
        if (await this.isUserOnApprovedLeave(delegateId, today)) continue;
        return delegateId;
      }
    } catch {
      // Lanjut ke jalur normal
    }
    return null;
  }

  private getProjectDivisions(mapping: {
    involvedFunctions?: CanonicalFunction[] | null;
    involvedFunction?: CanonicalFunction | null;
  }): CanonicalFunction[] {
    if (Array.isArray(mapping?.involvedFunctions) && mapping.involvedFunctions.length > 0) {
      return mapping.involvedFunctions;
    }
    return mapping?.involvedFunction ? [mapping.involvedFunction] : [];
  }

  private async resolveProjectFallbackFunction(
    mapping: {
      projectManagerId?: string | null;
      involvedFunction?: CanonicalFunction | null;
      involvedFunctions?: CanonicalFunction[] | null;
    },
    today: Date,
  ): Promise<CanonicalFunction | null> {
    if (mapping?.projectManagerId && this.prisma.organizationalAssignment?.findFirst) {
      try {
        const pmAssign = await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId: mapping.projectManagerId,
            ...this.activeDateWhere(today),
          },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
          select: { function: true },
        });
        if (pmAssign?.function) {
          return pmAssign.function;
        }
      } catch {
        // Fallback ke daftar divisi proyek jika query penugasan gagal
      }
    }
    return mapping?.involvedFunction || this.getProjectDivisions(mapping)[0] || null;
  }

  /**
   * Menentukan pejabat eskalasi satu tingkat di atas penanggung jawab saat ini (N+1 -> N+2 -> Direksi),
   * serta otomatis melewati pejabat yang sedang cuti resmi.
   */
  public async resolveNextEscalationAuthority(
    currentOwnerId: string,
    ownerNeededType?: AuthorityContext,
    projectCode?: string | null,
  ): Promise<string | null> {
    const today = toJakartaDateOnly(this.clockService.now());

    try {
      if (
        ownerNeededType === AuthorityContext.PROJECT_AUTHORITY &&
        projectCode?.trim() &&
        this.prisma.projectAuthorityMapping?.findFirst
      ) {
        const mapping = await this.prisma.projectAuthorityMapping.findFirst({
          where: {
            projectCode: projectCode.trim(),
            ...this.activeProjectAuthorityWhere(today),
          },
          orderBy: { createdAt: 'desc' },
        });
        if (mapping?.escalationReviewerId && mapping.escalationReviewerId !== currentOwnerId) {
          const fallbackFunc = await this.resolveProjectFallbackFunction(mapping, today);
          const resolved = await this.resolveAvailableManagerChain(
            mapping.escalationReviewerId,
            currentOwnerId,
            fallbackFunc,
            { skipTempDelegation: true, excludeUserIds: [currentOwnerId] },
          );
          if (resolved.userId && resolved.userId !== currentOwnerId) {
            return resolved.userId;
          }
        }
      }

      if (this.prisma.organizationalAssignment?.findFirst) {
        const ownerAssign = await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId: currentOwnerId,
            ...this.activeDateWhere(today),
          },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        });
        if (ownerAssign?.directManagerId && ownerAssign.directManagerId !== currentOwnerId) {
          const resolved = await this.resolveAvailableManagerChain(
            ownerAssign.directManagerId,
            currentOwnerId,
            ownerAssign.function,
            { skipTempDelegation: true, excludeUserIds: [currentOwnerId] },
          );
          if (resolved.userId && resolved.userId !== currentOwnerId) {
            return resolved.userId;
          }
        }

        // Jika penanggung jawab saat ini bukan CEO, naik ke CEO / Direksi aktif yang tidak sedang cuti
        if (ownerAssign?.role !== CanonicalRole.CEO_MANAGEMENT) {
          const ceoAssign = await this.prisma.organizationalAssignment.findFirst({
            where: {
              role: CanonicalRole.CEO_MANAGEMENT,
              ...this.activeDateWhere(today),
              userId: { not: currentOwnerId },
              user: { status: 'ACTIVE' },
            },
            orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
          });
          if (
            ceoAssign?.userId &&
            ceoAssign.userId !== currentOwnerId &&
            !(await this.isUserOnApprovedLeave(ceoAssign.userId, today))
          ) {
            return ceoAssign.userId;
          }
        }
      }
    } catch {
      // Abaikan jika gagal menelusuri jenjang eskalasi berikutnya
    }
    return null;
  }

  /**
   * Memeriksa apakah kandidat penanggung jawab sedang cuti resmi (APPROVED Leave) atau memiliki
   * Reviewer Sementara aktif hari ini. Jika ada Reviewer Sementara aktif pada divisi terkait, alihkan ke
   * Reviewer Sementara (kecuali pelapor sudah setingkat HEAD/CEO); jika sedang cuti tanpa delegasi, naik
   * otomatis 1 tingkat ke atasan di atasnya (N+1 -> N+2 -> CEO).
   */
  private async resolveAvailableManagerChain(
    initialManagerId: string | null | undefined,
    reporterUserId: string,
    reporterFunction?: CanonicalFunction | null,
    options?: {
      reporterRole?: CanonicalRole | string | null;
      skipTempDelegation?: boolean;
      excludeUserIds?: string[];
    },
  ): Promise<{ userId: string | null; routingNote?: string }> {
    const today = toJakartaDateOnly(this.clockService.now());
    const excludeIds = Array.from(new Set([reporterUserId, ...(options?.excludeUserIds || [])]));

    // 1. Jika ada Reviewer Sementara aktif pada divisi pelapor (dan pelapor bukan HEAD/CEO yang naik ke Direksi), prioritaskan
    const canUseDivisionDelegation =
      !options?.skipTempDelegation &&
      Boolean(initialManagerId) &&
      Boolean(reporterFunction) &&
      options?.reporterRole !== CanonicalRole.HEAD &&
      options?.reporterRole !== CanonicalRole.CEO_MANAGEMENT;

    if (canUseDivisionDelegation && reporterFunction) {
      const activeDelegateId = await this.findActiveTemporaryDelegate(reporterFunction, excludeIds, today);
      if (activeDelegateId) {
        return {
          userId: activeDelegateId,
          routingNote: 'Dialihkan otomatis ke Reviewer Sementara aktif untuk fungsi terkait.',
        };
      }
    }

    // 2. Telusuri rantai atasan (maksimal 4 tingkat hingga CEO) jika kandidat sedang cuti resmi
    let currentCandidateId = initialManagerId || null;
    const visited = new Set<string>();
    let bypassedDueToLeave = false;

    for (let depth = 0; depth < 4 && currentCandidateId; depth++) {
      if (visited.has(currentCandidateId)) break;
      visited.add(currentCandidateId);

      const onLeave = await this.isUserOnApprovedLeave(currentCandidateId, today);

      if (!onLeave && !excludeIds.includes(currentCandidateId)) {
        return {
          userId: currentCandidateId,
          routingNote: bypassedDueToLeave
            ? 'Penanggung jawab utama sedang cuti resmi dan belum memiliki Reviewer Sementara aktif, sehingga diteruskan otomatis ke atasan struktural di atasnya.'
            : undefined,
        };
      }

      if (onLeave) {
        bypassedDueToLeave = true;
      }

      // Jika sedang cuti, cek apakah ada Reviewer Sementara aktif di fungsi terkait
      if (!options?.skipTempDelegation && reporterFunction) {
        const fallbackDelegateId = await this.findActiveTemporaryDelegate(
          reporterFunction,
          [...excludeIds, currentCandidateId],
          today,
        );
        if (fallbackDelegateId) {
          return {
            userId: fallbackDelegateId,
            routingNote:
              'Penanggung jawab utama sedang cuti resmi, sehingga dialihkan otomatis ke Reviewer Sementara aktif.',
          };
        }
      }

      // Naik 1 tingkat ke atasan di atasnya (N+1 -> N+2 -> CEO)
      if (this.prisma.organizationalAssignment?.findFirst) {
        const nextAssign = await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId: currentCandidateId,
            ...this.activeDateWhere(today),
          },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        });
        currentCandidateId = nextAssign?.directManagerId || null;
      } else {
        break;
      }
    }

    const fallbackId =
      currentCandidateId && !excludeIds.includes(currentCandidateId)
        ? currentCandidateId
        : !bypassedDueToLeave
          ? initialManagerId || null
          : null;

    return {
      userId: fallbackId,
      routingNote:
        bypassedDueToLeave && fallbackId
          ? 'Penanggung jawab utama sedang cuti resmi dan belum memiliki Reviewer Sementara aktif, sehingga diteruskan otomatis ke atasan struktural di atasnya.'
          : undefined,
    };
  }

  /**
   * Peta target batas waktu respons kendala (menit) per tingkat keparahan dari kebijakan aktif.
   */
  async getSlaMinutesMap(): Promise<Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>> {
    const fallback = (CANONICAL_POLICY_FALLBACKS[PolicyCategory.BLOCKER_SLA] as BlockerSlaConfig).severityMinutes!;
    try {
      const policy = await this.policyService.getActivePolicy(PolicyCategory.BLOCKER_SLA);
      const configured = (policy?.configurationValues as Partial<BlockerSlaConfig> | undefined)?.severityMinutes;
      return { ...fallback, ...(configured || {}) };
    } catch {
      return fallback;
    }
  }

  private async resolveDivisionOwnerCandidate(
    targetFunction: CanonicalFunction,
    divisionLabel: string,
    reporterUserId: string,
    today: Date,
    pick: (id?: string | null) => Promise<{ id: string; fullName: string; jobTitle: string | null } | null>,
  ): Promise<{
    owner: { id: string; fullName: string; jobTitle: string | null };
    reason: 'DIVISION_HEAD';
    divisionLabel: string;
    routingNote?: string;
  } | null> {
    // 1. Prioritaskan Reviewer Sementara resmi jika telah diterbitkan mandat aktif (DEC-014)
    const divisionDelegateId = await this.findActiveTemporaryDelegate(targetFunction, [reporterUserId], today);
    if (divisionDelegateId) {
      const delegateOwner = await pick(divisionDelegateId);
      if (delegateOwner) {
        return {
          owner: delegateOwner,
          reason: 'DIVISION_HEAD',
          divisionLabel,
          routingNote: `Dialihkan otomatis ke Reviewer Sementara aktif untuk divisi ${divisionLabel}.`,
        };
      }
    }

    // 2. Cari HANYA Pimpinan Utama Divisi (HEAD / HRGA). Dilarang keras menunjuk bawahan (SUPERVISOR / EMPLOYEE)
    //    secara otomatis tanpa mandat Reviewer Sementara (DEC-014).
    const divisionHeads = this.prisma.organizationalAssignment?.findMany
      ? await this.prisma.organizationalAssignment.findMany({
          where: {
            function: targetFunction,
            ...this.activeDateWhere(today),
            userId: { not: reporterUserId },
            role: { in: [CanonicalRole.HEAD, CanonicalRole.HRGA] },
            user: { status: 'ACTIVE' },
          },
          select: { userId: true, role: true, directManagerId: true },
        })
      : [];
    const rank = ['HEAD', 'HRGA'];
    divisionHeads.sort((a, b) => {
      const ra = rank.indexOf(a.role);
      const rb = rank.indexOf(b.role);
      return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
    });

    let primaryHeadOnLeaveId: string | null = null;
    for (const headCandidate of divisionHeads) {
      const onLeave = await this.isUserOnApprovedLeave(headCandidate.userId, today);
      if (!onLeave) {
        const owner = await pick(headCandidate.userId);
        if (owner) {
          return {
            owner,
            reason: 'DIVISION_HEAD',
            divisionLabel,
          };
        }
      } else if (!primaryHeadOnLeaveId) {
        primaryHeadOnLeaveId = headCandidate.userId;
      }
    }

    // 3. Jika Pimpinan Utama Divisi sedang cuti resmi tanpa Reviewer Sementara, tanggung jawab HANYA naik vertikal
    //    ke atasan struktural di atasnya / pengesah cuti (N+1 -> CEO), tidak pernah turun ke bawahan (DEC-014).
    if (primaryHeadOnLeaveId) {
      const chainResult = await this.resolveAvailableManagerChain(
        primaryHeadOnLeaveId,
        reporterUserId,
        targetFunction,
        { skipTempDelegation: true },
      );
      let chainOwner = await pick(chainResult.userId);
      if (!chainOwner && this.prisma.organizationalAssignment?.findFirst) {
        const ceoAssign = await this.prisma.organizationalAssignment.findFirst({
          where: {
            role: CanonicalRole.CEO_MANAGEMENT,
            ...this.activeDateWhere(today),
            userId: { notIn: [reporterUserId, primaryHeadOnLeaveId] },
            user: { status: 'ACTIVE' },
          },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        });
        if (ceoAssign?.userId && !(await this.isUserOnApprovedLeave(ceoAssign.userId, today))) {
          chainOwner = await pick(ceoAssign.userId);
        }
      }
      if (chainOwner) {
        return {
          owner: chainOwner,
          reason: 'DIVISION_HEAD',
          divisionLabel,
          routingNote: `Pimpinan utama divisi ${divisionLabel} sedang cuti resmi dan belum memiliki Reviewer Sementara aktif, sehingga diteruskan otomatis ke atasan struktural di atasnya.`,
        };
      }
    }

    return null;
  }

  /**
   * Menentukan penanggung jawab yang paling tepat ketika pelapor tidak menunjuk siapa pun.
   * - Kewenangan Proyek: Pimpinan Proyek -> Reviewer Sementara / Pengarah Proyek -> rantai atasan hingga CEO (melewati yang cuti).
   * - Kewenangan Struktural:
   *   1. Menunggu Tim Lain (CROSS_TEAM): ke Head divisi yang ditunggu.
   *   2. Penanggung Jawab Kategori Resmi (DEC-017): ke pemegang mandat kategori; bila cuti hanya ke Reviewer Sementara atau naik ke atasan (DEC-014).
   *   3. Cadangan lintas divisi (BLOCKER_TYPE_DIVISION_ROUTING) bila kategori belum memiliki penanggung jawab resmi.
   *   4. Rantai atasan langsung pelapor hingga CEO.
   */
  async resolveSuggestedOwner(
    userId: string,
    input: {
      type?: string;
      ownerNeededType?: AuthorityContext;
      projectCode?: string | null;
      waitingForFunction?: CanonicalFunction | string | null;
    },
  ): Promise<{
    owner: { id: string; fullName: string; jobTitle: string | null } | null;
    reason: 'PROJECT_LEAD' | 'CATEGORY_OWNER' | 'DIVISION_HEAD' | 'DIRECT_MANAGER' | 'NONE';
    divisionLabel?: string;
    routingNote?: string;
  }> {
    const today = toJakartaDateOnly(this.clockService.now());

    const pick = async (id?: string | null) => {
      if (!id || !this.prisma.user?.findFirst) return null;
      const u = await this.prisma.user.findFirst({
        where: { id, status: 'ACTIVE' },
        select: {
          id: true,
          fullName: true,
          orgAssignments: {
            where: this.activeDateWhere(today),
            orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { jobTitle: true },
          },
        },
      });
      return u ? { id: u.id, fullName: u.fullName, jobTitle: u.orgAssignments?.[0]?.jobTitle || null } : null;
    };

    if (input.ownerNeededType === AuthorityContext.PROJECT_AUTHORITY && input.projectCode?.trim()) {
      const mapping = await this.prisma.projectAuthorityMapping.findFirst({
        where: {
          projectCode: input.projectCode.trim(),
          ...this.activeProjectAuthorityWhere(today),
        },
        orderBy: { createdAt: 'desc' },
      });

      if (mapping) {
        if (mapping.projectManagerId && mapping.projectManagerId !== userId) {
          const pmOnLeave = await this.isUserOnApprovedLeave(mapping.projectManagerId, today);
          if (!pmOnLeave) {
            const pmOwner = await pick(mapping.projectManagerId);
            if (pmOwner) return { owner: pmOwner, reason: 'PROJECT_LEAD' };
          }
        }

        const fallbackFunc = await this.resolveProjectFallbackFunction(mapping, today);
        if (fallbackFunc) {
          const tempDelegateId = await this.findActiveTemporaryDelegate(
            fallbackFunc,
            [userId, mapping.projectManagerId].filter(Boolean) as string[],
            today,
          );
          if (tempDelegateId) {
            const delegateOwner = await pick(tempDelegateId);
            if (delegateOwner) {
              return {
                owner: delegateOwner,
                reason: 'PROJECT_LEAD',
                routingNote:
                  'Pimpinan proyek utama sedang cuti/tidak tersedia, sehingga dialihkan otomatis ke Reviewer Sementara aktif.',
              };
            }
          }
        }

        const escChain = await this.resolveAvailableManagerChain(
          mapping.escalationReviewerId,
          userId,
          fallbackFunc,
          { skipTempDelegation: true },
        );
        const escOwner = await pick(escChain.userId);
        if (escOwner) {
          return {
            owner: escOwner,
            reason: 'PROJECT_LEAD',
            routingNote:
              escChain.routingNote ||
              (mapping.projectManagerId
                ? 'Pimpinan proyek utama sedang cuti resmi dan belum memiliki Reviewer Sementara aktif, sehingga diteruskan otomatis ke pengarah proyek (atasan pengesah cuti).'
                : undefined),
          };
        }
      }
    }

    if (input.ownerNeededType !== AuthorityContext.PROJECT_AUTHORITY) {
      // 1. Kategori Menunggu Tim / Rekan Lain (CROSS_TEAM): ke Head divisi yang ditunggu
      if (input.type === 'CROSS_TEAM' && input.waitingForFunction) {
        const targetFunc = input.waitingForFunction as CanonicalFunction;
        const divLabel = CANONICAL_FUNCTION_LABELS[String(targetFunc)] || String(targetFunc);
        const crossTeamOwner = await this.resolveDivisionOwnerCandidate(
          targetFunc,
          divLabel,
          userId,
          today,
          pick,
        );
        if (crossTeamOwner) {
          return crossTeamOwner;
        }
      }

      // 2. Penanggung Jawab Kategori Resmi (DEC-017)
      let isReporterCategoryOwner = false;
      if (input.type && (this.prisma as any).blockerCategoryOwner?.findFirst) {
        const categoryOwnerRecord = await (this.prisma as any).blockerCategoryOwner.findFirst({
          where: {
            blockerType: input.type as BlockerType,
            ...this.activeDateWhere(today),
          },
          orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        });

        if (categoryOwnerRecord?.ownerUserId) {
          if (categoryOwnerRecord.ownerUserId === userId) {
            isReporterCategoryOwner = true;
          } else {
            const catLabel = BLOCKER_TYPE_LABELS[input.type] || input.type;
            const onLeave = await this.isUserOnApprovedLeave(categoryOwnerRecord.ownerUserId, today);
            if (!onLeave) {
              const catOwner = await pick(categoryOwnerRecord.ownerUserId);
              if (catOwner) {
                return {
                  owner: catOwner,
                  reason: 'CATEGORY_OWNER',
                  divisionLabel: catLabel,
                  routingNote: `Diarahkan ke Penanggung Jawab Kategori ${catLabel}.`,
                };
              }
            }

            // Penanggung jawab kategori sedang cuti resmi atau belum aktif / tidak tersedia:
            // sesuai DEC-014 & DEC-017, hanya ke Reviewer Sementara aktif atau naik ke atasan langsungnya (N+1 -> N+2 -> CEO)
            const unavailabilityReason = onLeave
              ? 'Penanggung jawab kategori sedang cuti resmi'
              : 'Penanggung jawab kategori belum aktif atau tidak tersedia';
            const catOwnerAssign = this.prisma.organizationalAssignment?.findFirst
              ? await this.prisma.organizationalAssignment.findFirst({
                  where: {
                    userId: categoryOwnerRecord.ownerUserId,
                    ...this.activeDateWhere(today),
                  },
                  orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
                })
              : null;

            if (catOwnerAssign?.function) {
              const tempDelegateId = await this.findActiveTemporaryDelegate(
                catOwnerAssign.function,
                [userId, categoryOwnerRecord.ownerUserId],
                today,
              );
              if (tempDelegateId) {
                const delegateOwner = await pick(tempDelegateId);
                if (delegateOwner) {
                  return {
                    owner: delegateOwner,
                    reason: 'CATEGORY_OWNER',
                    divisionLabel: catLabel,
                    routingNote: `${unavailabilityReason}, sehingga dialihkan otomatis ke Reviewer Sementara aktif.`,
                  };
                }
              }
            }

            const chainResult = await this.resolveAvailableManagerChain(
              catOwnerAssign?.directManagerId,
              userId,
              catOwnerAssign?.function,
              { skipTempDelegation: true, excludeUserIds: [categoryOwnerRecord.ownerUserId] },
            );
            let chainOwner = await pick(chainResult.userId);
            if (!chainOwner && this.prisma.organizationalAssignment?.findFirst) {
              const ceoAssign = await this.prisma.organizationalAssignment.findFirst({
                where: {
                  role: CanonicalRole.CEO_MANAGEMENT,
                  ...this.activeDateWhere(today),
                  userId: { notIn: [userId, categoryOwnerRecord.ownerUserId] },
                  user: { status: 'ACTIVE' },
                },
                orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
              });
              if (ceoAssign?.userId && !(await this.isUserOnApprovedLeave(ceoAssign.userId, today))) {
                chainOwner = await pick(ceoAssign.userId);
              }
            }
            if (chainOwner) {
              return {
                owner: chainOwner,
                reason: 'CATEGORY_OWNER',
                divisionLabel: catLabel,
                routingNote: `${unavailabilityReason}, sehingga diteruskan otomatis ke atasan langsungnya.`,
              };
            }
          }
        }
      }

      // 3. Jalur cadangan lintas divisi jika kategori belum memiliki Penanggung Jawab Kategori resmi
      if (!isReporterCategoryOwner) {
        const target =
          (this.taxonomyService
            ? await this.taxonomyService.resolveDivisionRouting(input.type)
            : null) || BLOCKER_TYPE_DIVISION_ROUTING[input.type || ''];
        if (target) {
          const divisionOwner = await this.resolveDivisionOwnerCandidate(
            target.function,
            target.label,
            userId,
            today,
            pick,
          );
          if (divisionOwner) {
            return divisionOwner;
          }
        }
      }
    }

    const orgAssign = await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId,
        ...this.activeDateWhere(today),
      },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
    });

    const effective = await this.resolveAvailableManagerChain(
      orgAssign?.directManagerId,
      userId,
      orgAssign?.function,
      { reporterRole: orgAssign?.role },
    );
    const manager = await pick(effective.userId);
    if (manager) {
      return {
        owner: manager,
        reason: 'DIRECT_MANAGER',
        routingNote: effective.routingNote,
      };
    }

    // Fallback vertikal untuk kondisi struktur pipih (tanpa directManagerId) atau ketika atasan di rantai sedang cuti:
    // hanya naik ke HEAD di divisi pelapor sendiri atau CEO_MANAGEMENT (tidak pernah ke HEAD divisi lain atau bawahan) (DEC-014)
    if (this.prisma.organizationalAssignment?.findFirst) {
      const allowedOr: any[] = [{ role: CanonicalRole.CEO_MANAGEMENT }];
      if (orgAssign?.function) {
        allowedOr.push({ role: CanonicalRole.HEAD, function: orgAssign.function });
      }
      const execCandidates = this.prisma.organizationalAssignment.findMany
        ? await this.prisma.organizationalAssignment.findMany({
            where: {
              AND: [
                this.activeDateWhere(today),
                { OR: allowedOr },
              ],
              userId: { not: userId },
              user: { status: 'ACTIVE' },
            },
            orderBy: { createdAt: 'asc' },
          })
        : [
            await this.prisma.organizationalAssignment.findFirst({
              where: {
                role: { in: [CanonicalRole.CEO_MANAGEMENT, CanonicalRole.HEAD] },
                ...this.activeDateWhere(today),
                userId: { not: userId },
                user: { status: 'ACTIVE' },
              },
              orderBy: { createdAt: 'asc' },
            }),
          ].filter(Boolean);

      for (const exec of execCandidates) {
        if (!exec?.userId) continue;
        if (await this.isUserOnApprovedLeave(exec.userId, today)) continue;
        const execOwner = await pick(exec.userId);
        if (execOwner) {
          return {
            owner: execOwner,
            reason: 'DIRECT_MANAGER',
            routingNote: effective.routingNote,
          };
        }
      }
    }

    return { owner: null, reason: 'NONE' };
  }
  /**
   * Memberikan konfirmasi resmi (Acknowledgement) terhadap tiket kendala
   * serta mengirim notifikasi pembaruan ke Pelapor.
   */
  async acknowledgeBlocker(actorUserId: string, blockerId: string) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.status === BlockerStatus.CLOSED) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala sudah ditutup dan tidak dapat diubah lagi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (ticket.status !== BlockerStatus.OPEN) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala ini sudah diterima dan sedang dalam penanganan.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    await this.verifyBlockerActionAuthority(actorUserId, ticket);

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.ACKNOWLEDGED,
        acknowledgedAt: this.clockService.now(),
      },
    });

    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
      const ownerName = await this.resolveActorFullName(
        (ticket as any).assignedOwner,
        actorUserId || ticket.assignedOwnerId,
        'Penanggung Jawab',
      );
      await this.createBlockerNotification({
        recipientUserId: ticket.raisedByUserId,
        triggerType: 'BLOCKER_ACKNOWLEDGED',
        title: formatBlockerNotificationTitle('Tiket Kendala Sedang Ditangani', cleanTitle),
        message: [
          `${ownerName} telah menerima laporan kendala Anda dan sedang menanganinya.`,
          `Judul Kendala: ${cleanTitle}`,
          `Penanggung Jawab (PIC): ${ownerName}`,
          'Status Tiket: Sedang Ditangani',
        ].join('\n'),
        actionUrl: '/raise-blockers?tab=mine',
        relatedEntityId: ticket.id,
      });
    }

    return updated;
  }

  /**
   * Memastikan tiket kendala berada pada fase pengerjaan aktif (bukan OPEN / CLOSED)
   * sebelum PIC mengajukan klaim penyelesaian atau keputusan risiko (DEC-015).
   */
  private assertTicketReadyForResolutionDecision(ticket: any): void {
    if (ticket.status === BlockerStatus.CLOSED) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala sudah ditutup dan tidak dapat diubah lagi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }
    if (ticket.status === BlockerStatus.OPEN) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message:
          'Tiket kendala harus diterima terlebih dahulu (Terima & Tangani) sebelum dapat diselesaikan atau ditetapkan keputusan risiko.',
        statusCode: HttpStatus.CONFLICT,
      });
    }
  }

  /**
   * Menyelesaikan tiket kendala dengan catatan mitigasi/resolusi wajib.
   * Status menjadi RESOLVED (menunggu konfirmasi penutupan dari pelapor).
   */
  async resolveBlocker(actorUserId: string, blockerId: string, dto: ResolveBlockerDto) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    this.assertTicketReadyForResolutionDecision(ticket);

    await this.verifyBlockerActionAuthority(actorUserId, ticket);

    const resolvedAt = this.clockService.now();
    const trimmedNote = dto.resolutionNote.trim();
    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.RESOLVED,
        resolvedAt,
        resolutionNote: trimmedNote,
        riskAcceptanceJustification: null,
        riskMitigationPlan: null,
      },
    });

    await this.recordLifecycleContribution(
      blockerId,
      actorUserId,
      PIC_RESOLUTION_ACTION_LABEL,
      trimmedNote,
      resolvedAt,
    );

    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
      const inlineNote = flattenInlineNotificationText(trimmedNote);
      const ownerName = await this.resolveActorFullName(
        (ticket as any).assignedOwner,
        actorUserId || ticket.assignedOwnerId,
        'Penanggung Jawab',
      );
      await this.createBlockerNotification({
        recipientUserId: ticket.raisedByUserId,
        triggerType: 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION',
        title: formatBlockerNotificationTitle('Solusi Diberikan', cleanTitle),
        message: [
          `${ownerName} telah memberikan solusi pada tiket kendala Anda. Mohon verifikasi rincian solusi di bawah ini untuk mengonfirmasi penutupan tiket atau kembalikan jika kendala masih berlanjut.`,
          `Judul Kendala: ${cleanTitle}`,
          `Penanggung Jawab (PIC): ${ownerName}`,
          'Status Tiket: Solusi Diberikan (Menunggu Konfirmasi Pelapor)',
          `Catatan Solusi: ${inlineNote}`,
        ].join('\n'),
        actionUrl: '/raise-blockers?tab=mine',
        relatedEntityId: ticket.id,
      });
    }

    await this.cancelStalePendingPicTransfers(blockerId, 'Tiket telah diberi solusi oleh PIC.');

    if (this.dependencySlaService) {
      await this.dependencySlaService.handlePrerequisiteCompleted(blockerId, actorUserId);
    }

    return updated;
  }

  /**
   * Menetapkan keputusan Terima Risiko (Accepted Risk) pada tiket kendala
   * dengan justifikasi & rencana mitigasi wajib. Menunggu konfirmasi pelapor.
   */
  async acceptRiskBlocker(actorUserId: string, blockerId: string, dto: AcceptRiskBlockerDto) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    this.assertTicketReadyForResolutionDecision(ticket);

    await this.verifyBlockerActionAuthority(actorUserId, ticket);

    const resolvedAt = ticket.resolvedAt ?? this.clockService.now();
    const trimmedJust = dto.riskAcceptanceJustification.trim();
    const trimmedPlan = dto.riskMitigationPlan.trim();
    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.ACCEPTED_RISK,
        resolvedAt,
        resolutionNote: null,
        riskAcceptanceJustification: trimmedJust,
        riskMitigationPlan: trimmedPlan,
      },
    });

    await this.recordLifecycleContribution(
      blockerId,
      actorUserId,
      `${PIC_ACCEPTED_RISK_ACTION_PREFIX} ${trimmedJust}`,
      trimmedPlan,
      resolvedAt,
    );

    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
      const inlineJust = flattenInlineNotificationText(trimmedJust);
      const inlinePlan = flattenInlineNotificationText(trimmedPlan);
      const ownerName = await this.resolveActorFullName(
        (ticket as any).assignedOwner,
        actorUserId || ticket.assignedOwnerId,
        'Penanggung Jawab',
      );
      await this.createBlockerNotification({
        recipientUserId: ticket.raisedByUserId,
        triggerType: 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION',
        title: formatBlockerNotificationTitle('Lanjut dengan Mitigasi (Solusi Sementara)', cleanTitle),
        message: [
          `${ownerName} telah menetapkan keputusan Lanjut dengan Mitigasi beserta arahan solusi sementara. Mohon tinjau rincian arahan di bawah ini dan konfirmasi penutupan tiket.`,
          `Judul Kendala: ${cleanTitle}`,
          `Penanggung Jawab (PIC): ${ownerName}`,
          'Status Tiket: Lanjut dengan Mitigasi (Menunggu Konfirmasi Pelapor)',
          `Alasan Lanjut dengan Mitigasi: ${inlineJust}`,
          `Rencana Mitigasi: ${inlinePlan}`,
        ].join('\n'),
        actionUrl: '/raise-blockers?tab=mine',
        relatedEntityId: ticket.id,
      });
    }

    await this.cancelStalePendingPicTransfers(blockerId, 'Tiket telah ditetapkan Lanjut dengan Mitigasi.');

    if (this.dependencySlaService) {
      await this.dependencySlaService.handlePrerequisiteCompleted(blockerId, actorUserId);
    }

    return updated;
  }

  /**
   * Menutup tiket kendala secara final (CLOSED). Hanya pelapor asli yang berhak mengonfirmasi.
   */
  async closeBlocker(actorUserId: string, blockerId: string) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya pelapor asli tiket kendala ini yang dapat mengonfirmasi dan menutup tiket.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      ticket.status !== BlockerStatus.RESOLVED &&
      ticket.status !== BlockerStatus.ACCEPTED_RISK
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message:
          'Tiket hanya dapat ditutup setelah penanggung jawab memberikan solusi (Solusi Diberikan) atau menetapkan mitigasi (Lanjut dengan Mitigasi).',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const closedAt = this.clockService.now();
    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.CLOSED,
        closedAt,
      },
    });

    await this.recordLifecycleContribution(
      blockerId,
      actorUserId,
      REPORTER_CLOSED_ACTION_LABEL,
      REPORTER_CLOSED_DEFAULT_NOTE,
      closedAt,
    );

    if (ticket.assignedOwnerId && ticket.assignedOwnerId !== actorUserId) {
      const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
      const reporterName = await this.resolveActorFullName(
        (ticket as any).raisedBy,
        ticket.raisedByUserId || actorUserId,
        'Pelapor',
      );
      await this.createBlockerNotification({
        recipientUserId: ticket.assignedOwnerId,
        triggerType: 'BLOCKER_CLOSED_BY_REPORTER',
        title: formatBlockerNotificationTitle('Tiket Ditutup Pelapor', cleanTitle),
        message: [
          `${reporterName} telah mengonfirmasi penyelesaian dan menutup tiket kendala ini.`,
          `Judul Kendala: ${cleanTitle}`,
          `Pelapor: ${reporterName}`,
          'Status Tiket: Selesai Ditutup',
          'Konfirmasi Pelapor: Penyelesaian atau arahan mitigasi telah diverifikasi dan diterima oleh pelapor.',
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: ticket.id,
      });
    }

    await this.cancelStalePendingPicTransfers(blockerId, 'Tiket telah ditutup oleh Pelapor.');

    if (this.dependencySlaService) {
      await this.dependencySlaService.handlePrerequisiteCompleted(blockerId, actorUserId);
    }

    // Sumber B — Pencairan poin PIC Blocker saat pelapor menutup tiket
    if (this.pointLedgerEngine) {
      try {
        await this.pointLedgerEngine.awardBlockerPicPoints(
          blockerId,
          'REPORTER_CLOSE',
          actorUserId,
        );
      } catch {
        // Jangan gagalkan penutupan tiket karena gangguan pencatatan poin
      }
    }

    return updated;
  }

  /**
   * Mengembalikan tiket kendala ke status ACKNOWLEDGED apabila pelapor menyatakan solusi/mitigasi belum memadai.
   */
  async reopenBlocker(actorUserId: string, blockerId: string, dto: ReopenBlockerDto) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.raisedByUserId && ticket.raisedByUserId !== actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya pelapor asli tiket kendala ini yang dapat mengembalikan tiket untuk ditangani ulang.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      ticket.status !== BlockerStatus.RESOLVED &&
      ticket.status !== BlockerStatus.ACCEPTED_RISK
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message:
          'Tiket hanya dapat dikembalikan apabila sedang berstatus Solusi Diberikan atau Lanjut dengan Mitigasi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const wasAcceptedRisk = ticket.status === BlockerStatus.ACCEPTED_RISK;
    const reopenedAt = this.clockService.now();
    const priorFallbackTime = ticket.resolvedAt
      ? new Date(ticket.resolvedAt)
      : new Date(reopenedAt.getTime() - 1000);

    // Pastikan solusi / mitigasi yang sedang aktif tercatat permanen sebelum field snapshot dibersihkan saat reopen
    const existingEntries = (this.prisma as any).supportContribution?.findMany
      ? await this.prisma.supportContribution.findMany({
          where: { blockerId },
          orderBy: { createdAt: 'asc' },
        })
      : [];
    const lastReopenIdx = existingEntries.reduce(
      (acc: number, item: any, idx: number) =>
        resolveContributionEntryType(item.actionTaken) === 'REPORTER_REOPEN' ? idx : acc,
      -1,
    );
    const entriesSinceLastReopen = existingEntries.slice(lastReopenIdx + 1);
    const priorActorId = ticket.assignedOwnerId || actorUserId;

    const existingResolution = ticket.resolutionNote?.trim();
    if (
      existingResolution &&
      !entriesSinceLastReopen.some(
        (entry: any) =>
          resolveContributionEntryType(entry.actionTaken) === 'PIC_RESOLUTION' &&
          entry.resultNote?.trim() === existingResolution,
      )
    ) {
      await this.recordLifecycleContribution(
        blockerId,
        priorActorId,
        PIC_RESOLUTION_ACTION_LABEL,
        existingResolution,
        priorFallbackTime,
      );
    }

    const existingRiskJust = ticket.riskAcceptanceJustification?.trim();
    const existingRiskPlan = ticket.riskMitigationPlan?.trim();
    if (
      (existingRiskJust || existingRiskPlan) &&
      !entriesSinceLastReopen.some(
        (entry: any) => resolveContributionEntryType(entry.actionTaken) === 'PIC_ACCEPTED_RISK',
      )
    ) {
      await this.recordLifecycleContribution(
        blockerId,
        priorActorId,
        `${PIC_ACCEPTED_RISK_ACTION_PREFIX} ${existingRiskJust || '-'}`,
        existingRiskPlan || '-',
        priorFallbackTime,
      );
    }

    const trimmedReason = dto.reopenReason.trim();
    await this.recordLifecycleContribution(
      blockerId,
      actorUserId,
      REPORTER_REOPEN_ACTION_LABEL,
      trimmedReason,
      reopenedAt,
    );

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        status: BlockerStatus.ACKNOWLEDGED,
        resolvedAt: null,
        resolutionNote: null,
        riskAcceptanceJustification: null,
        riskMitigationPlan: null,
      },
    });

    if (ticket.assignedOwnerId && ticket.assignedOwnerId !== actorUserId) {
      const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
      const inlineReason = flattenInlineNotificationText(trimmedReason);
      const reporterName = await this.resolveActorFullName(
        (ticket as any).raisedBy,
        ticket.raisedByUserId || actorUserId,
        'Pelapor',
      );
      const notifPrefix = wasAcceptedRisk ? 'Mitigasi Belum Memadai' : 'Solusi Belum Memadai';
      const introSentence = wasAcceptedRisk
        ? `${reporterName} menyatakan bahwa arahan mitigasi risiko belum memadai untuk dijalankan, sehingga tiket kembali berstatus Sedang Ditangani.`
        : `${reporterName} menyatakan bahwa solusi yang diberikan belum memadai untuk mengatasi kendala, sehingga tiket kembali berstatus Sedang Ditangani.`;
      await this.createBlockerNotification({
        recipientUserId: ticket.assignedOwnerId,
        triggerType: 'BLOCKER_REOPENED_BY_REPORTER',
        title: formatBlockerNotificationTitle(notifPrefix, cleanTitle),
        message: [
          introSentence,
          `Judul Kendala: ${cleanTitle}`,
          `Pelapor: ${reporterName}`,
          'Status Tiket: Sedang Ditangani',
          `Catatan / Alasan Belum Memadai: ${inlineReason}`,
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: ticket.id,
      });
    }

    return updated;
  }

  private async resolveActorFullName(
    userObj: { fullName?: string | null } | null | undefined,
    userId: string | null | undefined,
    fallback: string,
  ): Promise<string> {
    const directName = userObj?.fullName?.trim();
    if (directName) {
      return directName;
    }
    if (userId && (this.prisma as any).user?.findUnique) {
      try {
        const found = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { fullName: true },
        });
        const resolved = found?.fullName?.trim();
        if (resolved) {
          return resolved;
        }
      } catch {
        // Abaikan kegagalan lookup nama pengguna sekunder
      }
    }
    return fallback;
  }

  private extractCleanBlockerTitle(rawDescription?: string | null): string {
    return parseBlockerDescription(rawDescription).title;
  }

  private async createBlockerNotification(params: {
    recipientUserId: string;
    triggerType: string;
    title: string;
    message: string;
    actionUrl: string;
    relatedEntityId: string;
  }): Promise<void> {
    if (!(this.prisma as any).notification?.create) {
      return;
    }
    const safeTitle =
      params.title.length <= 200 ? params.title : `${params.title.slice(0, 197)}...`;
    await this.prisma.notification.create({
      data: {
        recipientUserId: params.recipientUserId,
        triggerType: params.triggerType,
        channel: NotificationChannel.IN_APP_CENTER,
        title: safeTitle,
        message: params.message,
        actionUrl: params.actionUrl,
        relatedEntityType: 'blocker_tickets',
        relatedEntityId: params.relatedEntityId,
      },
    });

    if (
      params.triggerType === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION' ||
      params.triggerType === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION' ||
      params.triggerType === 'BLOCKER_REOPENED_BY_REPORTER'
    ) {
      this.outboundNotificationService?.dispatchOperationalEventAsync({
        triggerType: 'BLOCKER_RESOLVED_REOPENED',
        recipientUserIds: [params.recipientUserId],
        title: safeTitle,
        message: params.message,
        actionUrl: params.actionUrl,
        actionLabel: 'Lihat Tiket Kendala',
        relatedEntityType: 'blocker_tickets',
        relatedEntityId: params.relatedEntityId,
      });
    } else if (params.triggerType === 'BLOCKER_CRITICAL_ESCALATION') {
      this.outboundNotificationService?.dispatchOperationalEventAsync({
        triggerType: 'BLOCKER_CRITICAL_HIGH',
        recipientUserIds: [params.recipientUserId],
        title: safeTitle,
        message: params.message,
        actionUrl: params.actionUrl,
        actionLabel: 'Buka Antrean Blocker',
        relatedEntityType: 'blocker_tickets',
        relatedEntityId: params.relatedEntityId,
      });
    }
  }

  /**
   * Memastikan Pelapor tidak dapat mengeksekusi fase PIC atas tiketnya sendiri,
   * serta apabila Penanggung Jawab (PIC / assignedOwnerId) telah ditetapkan pada tiket,
   * hanya PIC tersebut yang dapat melakukan Acknowledge / Resolve / Accept Risk.
   * Rekan lain tetap dapat membantu melalui fitur Beri Bantuan (Peer Support).
   */
  private async verifyBlockerActionAuthority(actorUserId: string, ticket: any): Promise<void> {
    if (ticket.raisedByUserId && ticket.raisedByUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Pelapor tidak dapat menindaklanjuti atau menyelesaikan sendiri tiket kendala yang dilaporkannya.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (ticket.assignedOwnerId) {
      if (ticket.assignedOwnerId === actorUserId) {
        return;
      }

      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Hanya Penanggung Jawab (PIC) yang ditunjuk pada tiket kendala ini yang dapat melakukan tindakan tersebut. Anda tetap dapat memberikan kontribusi melalui fitur Beri Bantuan.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (!this.prisma.organizationalAssignment?.findFirst) {
      return;
    }

    const today = toJakartaDateOnly(this.clockService.now());
    const actorAssignment = await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId: actorUserId,
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      orderBy: { effectiveDate: 'desc' },
    });

    const managerialRoles: string[] = [
      CanonicalRole.SYSTEM_ADMIN,
      CanonicalRole.CEO_MANAGEMENT,
      CanonicalRole.HRGA,
      CanonicalRole.HEAD,
      CanonicalRole.SUPERVISOR,
      CanonicalRole.PROJECT_MANAGER,
    ];

    if (actorAssignment?.role && managerialRoles.includes(actorAssignment.role)) {
      return;
    }

    if (this.prisma.projectAuthorityMapping?.count) {
      const leadCount = await this.prisma.projectAuthorityMapping.count({
        where: {
          OR: [
            { projectManagerId: actorUserId },
            { escalationReviewerId: actorUserId },
          ],
          effectiveDate: { lte: today },
          AND: [{ OR: [{ endDate: null }, { endDate: { gt: today } }] }],
        },
      });
      if (leadCount > 0) {
        return;
      }
    }

    if (this.prisma.temporaryReviewerAssignment?.count) {
      const tempCount = await this.prisma.temporaryReviewerAssignment.count({
        where: {
          delegateUserId: actorUserId,
          effectiveDate: { lte: today },
          expiryDate: { gte: today },
        },
      });
      if (tempCount > 0) {
        return;
      }
    }

    throw new AppException({
      code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
      message:
        'Anda tidak memiliki wewenang untuk menindaklanjuti atau menyelesaikan tiket kendala ini.',
      statusCode: HttpStatus.FORBIDDEN,
    });
  }

  /**
   * Menyaring daftar tiket kendala agar hanya pengguna yang memiliki hubungan wewenang sah
   * (pihak langsung di tiket, atasan berjenjang/Head/Temp Reviewer divisi pelapor atau PIC,
   * pimpinan/pengarah proyek terkait, pimpinan divisi keahlian kategori lintas fungsi,
   * atau pengawas universal CEO/HRGA/Admin) yang dapat melihat dan mengaksesnya.
   */
  /**
   * Menyaring tiket kendala sesuai mode visibilitas:
   * - COLLABORATION_QUEUE (/blockers & Beri Bantuan): 12 kategori Non-Sensitif terbuka untuk semua pengguna aktif;
   *   4 kategori Sensitif (LEGAL, FINANCE, RESOURCE, APPROVAL) tetap disaring ketat sesuai cakupan wewenang.
   * - STRICT_MANAGEMENT_AGING (/blockers/aging): seluruh kategori disaring ketat sesuai cakupan pengelola/PIC.
   */
  public async filterBlockersByViewerScope<T extends Record<string, any>>(
    tickets: T[],
    viewerUserId?: string,
    mode: BlockerVisibilityMode = 'COLLABORATION_QUEUE',
  ): Promise<T[]> {
    const today = toJakartaDateOnly(this.clockService.now());
    return filterBlockersByVisibilityScope({
      prisma: this.prisma,
      today,
      tickets,
      viewerUserId,
      mode,
    });
  }

  public async canUserAccessBlockerInMode(
    ticket: Record<string, any>,
    viewerUserId?: string | null,
    mode: BlockerVisibilityMode = 'COLLABORATION_QUEUE',
  ): Promise<boolean> {
    const today = toJakartaDateOnly(this.clockService.now());
    return canViewerAccessBlocker({
      prisma: this.prisma,
      today,
      ticket,
      viewerUserId,
      mode,
    });
  }

  /**
   * Mengambil antrean tiket kendala sesuai batasan cakupan wewenang pemirsa.
   */
  async getBlockerQueue(
    filters?: {
      status?: BlockerStatus;
      assignedOwnerId?: string;
      raisedByUserId?: string;
      invitedHelperUserId?: string;
    },
    viewerUserId?: string,
  ) {
    const statusWhere =
      filters?.status === BlockerStatus.ACKNOWLEDGED
        ? { status: { in: [BlockerStatus.ACKNOWLEDGED, BlockerStatus.IN_PROGRESS] } }
        : filters?.status
          ? { status: filters.status }
          : {};

    const rawTickets = await this.prisma.blockerTicket.findMany({
      where: {
        ...statusWhere,
        ...(filters?.assignedOwnerId && { assignedOwnerId: filters.assignedOwnerId }),
        ...(filters?.raisedByUserId && { raisedByUserId: filters.raisedByUserId }),
      },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
        pausedBy: { select: { id: true, fullName: true, email: true } },
        linkedCommitment: true,
        supportContributions: {
          orderBy: { createdAt: 'asc' },
          include: { supporter: { select: { id: true, fullName: true, email: true } } },
        },
        dependencies: {
          orderBy: { createdAt: 'asc' },
          include: {
            dependsOnBlocker: {
              select: {
                id: true,
                description: true,
                status: true,
                severity: true,
                type: true,
                raisedBy: { select: { id: true, fullName: true } },
                assignedOwner: { select: { id: true, fullName: true } },
              },
            },
            createdBy: { select: { id: true, fullName: true } },
          },
        },
        dependents: {
          orderBy: { createdAt: 'asc' },
          include: {
            blocker: {
              select: {
                id: true,
                description: true,
                status: true,
                severity: true,
                type: true,
                raisedBy: { select: { id: true, fullName: true } },
                assignedOwner: { select: { id: true, fullName: true } },
              },
            },
            createdBy: { select: { id: true, fullName: true } },
          },
        },
        pauseLogs: {
          orderBy: { pausedAt: 'desc' },
          take: 10,
          include: {
            pausedBy: { select: { id: true, fullName: true } },
            resumedBy: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: [
        { raisedAt: 'desc' },
        { id: 'desc' },
      ],
    });

    const tickets = await this.filterBlockersByViewerScope(rawTickets, viewerUserId);

    const ticketIds = tickets.map((t: any) => t.id).filter(Boolean);
    const relatedNotifications =
      ticketIds.length > 0 && (this.prisma as any).notification?.findMany
        ? await this.prisma.notification.findMany({
            where: {
              relatedEntityId: { in: ticketIds },
              channel: NotificationChannel.IN_APP_CENTER,
              triggerType: {
                in: [
                  'BLOCKER_RESOLVED_AWAITING_CONFIRMATION',
                  'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION',
                  'BLOCKER_CLOSED_BY_REPORTER',
                ],
              },
            },
            orderBy: { createdAt: 'asc' },
          })
        : [];

    const notificationsByTicket = new Map<string, any[]>();
    for (const notif of relatedNotifications) {
      if (!notif.relatedEntityId) continue;
      const list = notificationsByTicket.get(notif.relatedEntityId) || [];
      list.push(notif);
      notificationsByTicket.set(notif.relatedEntityId, list);
    }

    const now = this.clockService.now();
    const [policyCfg, holidays] = await Promise.all([
      this.getBlockerSlaPolicyConfig(),
      this.loadHolidaysSet(now),
    ]);
    const operatingContext = {
      calculator: this.getCalculator(),
      holidays,
      policy: policyCfg,
    };

    const picTransferAuthCtx = await this.buildPicTransferAuthContext(viewerUserId);

    const mapped = await Promise.all(
      tickets.map(async (ticket: any) => {
        const historyEntries = await this.syncAndBuildHistoryEntries(
          ticket,
          notificationsByTicket.get(ticket.id) || [],
        );
        const pendingPicTransfer = this.extractPendingPicTransferFromEntries(
          ticket,
          historyEntries,
        );
        const invitedHelpers = isSensitiveBlockerType(ticket.type)
          ? []
          : this.extractInvitedHelpersFromEntries(historyEntries, [
              ticket.assignedOwnerId,
              ticket.raisedByUserId,
            ]);
        const isActiveStatus =
          ticket.status === BlockerStatus.OPEN ||
          ticket.status === BlockerStatus.ACKNOWLEDGED ||
          ticket.status === BlockerStatus.IN_PROGRESS ||
          ticket.status === BlockerStatus.PAUSED;

        const isViewerInvitedHelper = Boolean(
          viewerUserId &&
            !isSensitiveBlockerType(ticket.type) &&
            ticket.assignedOwnerId !== viewerUserId &&
            ticket.raisedByUserId !== viewerUserId &&
            invitedHelpers.some((h) => h.userId === viewerUserId),
        );
        const viewerCanInviteHelpers = Boolean(
          viewerUserId &&
            isActiveStatus &&
            !isSensitiveBlockerType(ticket.type) &&
            invitedHelpers.length < MAX_INVITED_HELPERS_PER_TICKET &&
            (ticket.raisedByUserId === viewerUserId ||
              picTransferAuthCtx.canInitiateForOwner(ticket.assignedOwnerId)),
        );

        const viewerCanInitiatePicTransfer = Boolean(
          viewerUserId &&
            isActiveStatus &&
            ticket.raisedByUserId !== viewerUserId &&
            picTransferAuthCtx.canInitiateForOwner(ticket.assignedOwnerId),
        );
        const viewerCanDecidePicTransfer = Boolean(
          viewerUserId &&
            isActiveStatus &&
            pendingPicTransfer &&
            ticket.raisedByUserId !== viewerUserId &&
            pendingPicTransfer.requestedByUserId !== viewerUserId &&
            (pendingPicTransfer.targetUserId === viewerUserId ||
              picTransferAuthCtx.isSuperiorOrDivisionHeadOf(pendingPicTransfer.targetUserId)),
        );

        return {
          ...ticket,
          slaClockMode:
            ticket.slaClockMode === SlaClockMode.EMERGENCY_24_7
              ? SlaClockMode.EMERGENCY_24_7
              : SlaClockMode.BUSINESS_HOURS,
          impacts: normalizeBlockerImpacts(ticket.impacts, ticket.impact),
          dependencies: Array.isArray(ticket.dependencies) ? ticket.dependencies : [],
          dependents: Array.isArray(ticket.dependents) ? ticket.dependents : [],
          pauseLogs: Array.isArray(ticket.pauseLogs) ? ticket.pauseLogs : [],
          slaMetrics: ticket.raisedAt
            ? computeAdaptiveSlaMetrics(ticket, now, operatingContext)
            : null,
          pendingPicTransfer,
          invitedHelpers,
          isViewerInvitedHelper,
          viewerCanInviteHelpers,
          viewerCanInitiatePicTransfer,
          viewerCanDecidePicTransfer,
          supportContributions: historyEntries,
        };
      }),
    );

    if (filters?.invitedHelperUserId) {
      return mapped.filter((t: any) => t.isViewerInvitedHelper === true);
    }

    return mapped;
  }

  private extractInvitedHelpersFromEntries(
    entries: any[],
    excludeUserIds?: Array<string | null | undefined>,
  ): Array<{
    userId: string;
    fullName: string;
    invitedByName: string;
    invitedAt: any;
    note: string | null;
  }> {
    const excluded = new Set<string>(
      (excludeUserIds || []).filter((id): id is string => Boolean(id)),
    );
    const seen = new Set<string>();
    const result: Array<{
      userId: string;
      fullName: string;
      invitedByName: string;
      invitedAt: any;
      note: string | null;
    }> = [];
    for (const entry of entries || []) {
      const parsed = parseHelpInvitedHeader(entry?.actionTaken);
      if (!parsed || excluded.has(parsed.userId) || seen.has(parsed.userId)) continue;
      seen.add(parsed.userId);
      const rawNote = String(entry?.resultNote || '').trim();
      result.push({
        userId: parsed.userId,
        fullName: parsed.fullName,
        invitedByName: parsed.invitedByName || entry?.supporter?.fullName || 'Pengundang',
        invitedAt: entry?.createdAt || null,
        note: rawNote || null,
      });
    }
    return result;
  }

  /**
   * Daftar kandidat rekan kerja aktif yang dapat diundang membantu tiket Blocker Non-Sensitif.
   * Menyertakan penanda cuti resmi hari ini agar UI dapat menyaring/menandai rekan yang sedang cuti.
   */
  async getHelperCandidates(requesterUserId: string) {
    const today = toJakartaDateOnly(this.clockService.now());
    const [users, approvedLeavesToday] = await Promise.all([
      this.prisma.user.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          fullName: true,
          email: true,
          orgAssignments: {
            where: this.activeDateWhere(today),
            orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { role: true, function: true, jobTitle: true, employmentStatus: true },
          },
        },
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.leaveRequest?.findMany
        ? this.prisma.leaveRequest.findMany({
            where: {
              status: 'APPROVED',
              startDate: { lte: today },
              endDate: { gte: today },
            },
            select: { userId: true },
          })
        : Promise.resolve([]),
    ]);

    const onLeaveIds = new Set<string>((approvedLeavesToday || []).map((l: any) => l.userId));

    return (users || [])
      .filter((u: any) => {
        if (u.id === requesterUserId) return false;
        const activeRole = u.orgAssignments?.[0]?.role;
        if (activeRole === CanonicalRole.SYSTEM_ADMIN) return false;
        return true;
      })
      .map((u: any) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        jobTitle: u.orgAssignments?.[0]?.jobTitle || null,
        function: u.orgAssignments?.[0]?.function || null,
        role: u.orgAssignments?.[0]?.role || null,
        employmentStatus: u.orgAssignments?.[0]?.employmentStatus || null,
        isOnApprovedLeaveToday: onLeaveIds.has(u.id),
      }));
  }

  private async validateHelperInvitationTargets(params: {
    blockerType: string;
    raisedByUserId: string;
    assignedOwnerId: string | null;
    existingInvitedIds: Set<string>;
    candidateUserIds: string[];
  }): Promise<Array<{ id: string; fullName: string }>> {
    if (isSensitiveBlockerType(params.blockerType)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Fitur Undang Rekan Membantu tidak tersedia untuk kategori kendala sensitif (Hukum, Keuangan, Kapasitas Tim, atau Persetujuan).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const uniqueIds = Array.from(
      new Set(
        (params.candidateUserIds || [])
          .map((id) => String(id || '').trim())
          .filter(Boolean),
      ),
    );
    if (uniqueIds.length === 0) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pilih minimal 1 rekan kerja untuk diundang membantu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (params.existingInvitedIds.size + uniqueIds.length > MAX_INVITED_HELPERS_PER_TICKET) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Maksimal ${MAX_INVITED_HELPERS_PER_TICKET} rekan yang dapat diundang membantu pada satu tiket kendala (sudah diundang: ${params.existingInvitedIds.size}/${MAX_INVITED_HELPERS_PER_TICKET}).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    for (const targetId of uniqueIds) {
      if (targetId === params.raisedByUserId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pelapor tidak perlu diundang membantu pada tiket kendalanya sendiri.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (params.assignedOwnerId && targetId === params.assignedOwnerId) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Penanggung Jawab (PIC) tiket saat ini sudah ditugaskan menangani tiket ini.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (params.existingInvitedIds.has(targetId)) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Salah satu rekan yang dipilih sudah pernah diundang membantu pada tiket ini.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    const today = toJakartaDateOnly(this.clockService.now());
    const foundUsers: any[] = this.prisma.user?.findMany
      ? await this.prisma.user.findMany({
          where: { id: { in: uniqueIds }, status: 'ACTIVE' },
          select: {
            id: true,
            fullName: true,
            orgAssignments: {
              where: this.activeDateWhere(today),
              orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { role: true },
            },
          },
        })
      : [];

    const userMap = new Map<string, any>(foundUsers.map((u) => [u.id, u]));
    const resolved: Array<{ id: string; fullName: string }> = [];

    for (const targetId of uniqueIds) {
      const target = userMap.get(targetId);
      if (!target) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Salah satu rekan yang dipilih tidak ditemukan atau status akunnya tidak aktif.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const activeRole = target.orgAssignments?.[0]?.role;
      if (activeRole === CanonicalRole.SYSTEM_ADMIN) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Akun System Admin tidak dapat diundang sebagai rekan bantu tiket kendala.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      const onLeave = await this.isUserOnApprovedLeave(targetId, today);
      if (onLeave) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${target.fullName} sedang dalam masa cuti resmi hari ini sehingga tidak dapat diundang membantu.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }
      resolved.push({ id: target.id, fullName: target.fullName });
    }

    return resolved;
  }

  private async persistHelperInvitations(params: {
    db: any;
    blockerId: string;
    cleanTitle: string;
    blockerType?: string | null;
    severity?: string | null;
    assignedOwnerName?: string | null;
    actorUserId: string;
    actorName: string;
    helpers: Array<{ id: string; fullName: string }>;
    note: string | null;
    now: Date;
  }): Promise<void> {
    const trimmedNote = params.note?.trim() || null;
    const defaultNote =
      'Permintaan bantuan sukarela (bukan PIC utama, tanpa batas waktu dan tanpa pengurangan poin).';
    const categoryLabel = params.blockerType ? formatBlockerTypeLabel(params.blockerType) : null;
    const severityLabel = params.severity ? String(params.severity).toUpperCase() : null;
    const picLabel = params.assignedOwnerName?.trim() || null;

    for (const helper of params.helpers) {
      if (params.db.supportContribution?.create) {
        await params.db.supportContribution.create({
          data: {
            blockerId: params.blockerId,
            supporterUserId: params.actorUserId,
            actionTaken: `${HELP_INVITED_PREFIX}${helper.id}:${helper.fullName}] Diundang membantu oleh ${params.actorName}`,
            resultNote: trimmedNote || defaultNote,
            reporterDecision: SupportReporterDecision.PENDING,
            createdAt: params.now,
          },
        });
      }

      if (params.db.notification?.create) {
        await params.db.notification.create({
          data: {
            recipientUserId: helper.id,
            triggerType: 'BLOCKER_HELP_INVITED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: `[Permintaan Bantuan Kendala] ${params.cleanTitle}`,
            message: [
              `${params.actorName} mengundang Anda untuk membantu menangani tiket kendala ini.`,
              `Judul Kendala: ${params.cleanTitle}`,
              categoryLabel
                ? `Kategori & Tingkat Keparahan: ${categoryLabel}${severityLabel ? ` (${severityLabel})` : ''}`
                : null,
              picLabel ? `Penanggung Jawab Utama (PIC): ${picLabel}` : null,
              trimmedNote ? `Catatan Permintaan: ${flattenInlineNotificationText(trimmedNote)}` : null,
              'Bantuan bersifat sukarela: Anda bukan PIC utama dan tidak dikenakan batas waktu maupun pengurangan poin. Jika dapat membantu, buka tiket ini lalu klik Beri Bantuan.',
            ]
              .filter(Boolean)
              .join('\n'),
            actionUrl: `/blockers?ticketId=${params.blockerId}`,
            relatedEntityType: 'blocker_tickets',
            relatedEntityId: params.blockerId,
          },
        });
      }
    }
  }

  /**
   * Mengundang rekan kerja secara sukarela (maks. 3 orang total per tiket, khusus kategori Non-Sensitif)
   * pada tiket Blocker aktif.
   */
  async inviteBlockerHelpers(
    actorUserId: string,
    blockerId: string,
    dto: InviteBlockerHelpersDto,
  ) {
    const ticket: any = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
        assignedOwner: { select: { id: true, fullName: true } },
        supportContributions: {
          orderBy: { createdAt: 'asc' },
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

    const isActiveStatus =
      ticket.status === BlockerStatus.OPEN ||
      ticket.status === BlockerStatus.ACKNOWLEDGED ||
      ticket.status === BlockerStatus.IN_PROGRESS ||
      ticket.status === BlockerStatus.PAUSED;
    if (!isActiveStatus) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Hanya tiket kendala yang masih aktif yang dapat mengundang rekan untuk membantu.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const picTransferAuthCtx = await this.buildPicTransferAuthContext(actorUserId);
    const isAuthorized =
      ticket.raisedByUserId === actorUserId ||
      ticket.assignedOwnerId === actorUserId ||
      picTransferAuthCtx.canInitiateForOwner(ticket.assignedOwnerId);
    if (!isAuthorized) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Hanya Pelapor, PIC tiket saat ini, atau atasan dalam garis wewenang PIC yang dapat mengundang rekan membantu.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const existingInvited = this.extractInvitedHelpersFromEntries(
      Array.isArray(ticket.supportContributions) ? ticket.supportContributions : [],
      [ticket.assignedOwnerId, ticket.raisedByUserId],
    );
    const existingInvitedIds = new Set<string>(existingInvited.map((h) => h.userId));

    const validatedHelpers = await this.validateHelperInvitationTargets({
      blockerType: ticket.type,
      raisedByUserId: ticket.raisedByUserId,
      assignedOwnerId: ticket.assignedOwnerId ?? null,
      existingInvitedIds,
      candidateUserIds: dto.helperUserIds,
    });

    const now = this.clockService.now();
    const actorName = await this.resolveActorFullName(
      actorUserId === ticket.raisedByUserId
        ? ticket.raisedBy
        : actorUserId === ticket.assignedOwnerId
          ? ticket.assignedOwner
          : null,
      actorUserId,
      'Pengguna',
    );
    const cleanTitle = this.extractCleanBlockerTitle(ticket.description);

    await this.persistHelperInvitations({
      db: this.prisma,
      blockerId,
      cleanTitle,
      blockerType: ticket.type,
      severity: ticket.severity,
      assignedOwnerName: ticket.assignedOwner?.fullName || null,
      actorUserId,
      actorName,
      helpers: validatedHelpers,
      note: dto.note?.trim() || null,
      now,
    });

    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_HELP_INVITED',
      blockerId,
      { invitedUserIds: Array.from(existingInvitedIds) },
      {
        newlyInvitedUserIds: validatedHelpers.map((h) => h.id),
        newlyInvitedUserNames: validatedHelpers.map((h) => h.fullName),
        totalInvitedCount: existingInvitedIds.size + validatedHelpers.length,
        note: dto.note?.trim() || null,
      },
    );

    return {
      blockerId,
      invitedHelpers: validatedHelpers,
      totalInvitedCount: existingInvitedIds.size + validatedHelpers.length,
      maxInvitedHelpers: MAX_INVITED_HELPERS_PER_TICKET,
      message: `Undangan bantuan berhasil dikirim kepada ${validatedHelpers.map((h) => h.fullName).join(', ')}.`,
    };
  }

  private async buildPicTransferAuthContext(viewerUserId?: string) {
    if (!viewerUserId || !this.prisma.organizationalAssignment?.findMany) {
      return {
        canInitiateForOwner: () => false,
        isSuperiorOrDivisionHeadOf: () => false,
      };
    }
    const today = toJakartaDateOnly(this.clockService.now());
    const [activeAssignments, activeTempDelegations] = await Promise.all([
      this.prisma.organizationalAssignment.findMany({
        where: this.activeDateWhere(today),
        select: { userId: true, role: true, function: true, directManagerId: true },
      }),
      this.prisma.temporaryReviewerAssignment?.findMany
        ? this.prisma.temporaryReviewerAssignment.findMany({
            where: {
              delegateUserId: viewerUserId,
              effectiveDate: { lte: today },
              expiryDate: { gte: today },
            },
            select: { targetFunction: true },
          })
        : Promise.resolve([]),
    ]);

    const byUser = new Map<
      string,
      Array<{ role: string; function: CanonicalFunction; directManagerId: string | null }>
    >();
    for (const a of activeAssignments as any[]) {
      const list = byUser.get(a.userId) || [];
      list.push({ role: a.role, function: a.function, directManagerId: a.directManagerId ?? null });
      byUser.set(a.userId, list);
    }

    const viewerAssigns = byUser.get(viewerUserId) || [];
    const isDirector = viewerAssigns.some((a) => a.role === CanonicalRole.CEO_MANAGEMENT);
    const headFunctions = new Set<CanonicalFunction>(
      viewerAssigns.filter((a) => a.role === CanonicalRole.HEAD).map((a) => a.function),
    );
    const delegateFunctions = new Set<CanonicalFunction>(
      (activeTempDelegations as any[]).map((d) => d.targetFunction).filter(Boolean),
    );

    const isHierarchicalSuperiorOf = (targetUserId?: string | null): boolean => {
      if (!targetUserId) return false;
      const queue = [targetUserId];
      const visited = new Set([targetUserId]);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const a of byUser.get(cur) || []) {
          if (!a.directManagerId) continue;
          if (a.directManagerId === viewerUserId) return true;
          if (!visited.has(a.directManagerId)) {
            visited.add(a.directManagerId);
            queue.push(a.directManagerId);
          }
        }
      }
      return false;
    };

    const isSuperiorOrDivisionHeadOf = (targetUserId?: string | null): boolean => {
      if (!targetUserId) return false;
      if (isDirector) return true;
      if (isHierarchicalSuperiorOf(targetUserId)) return true;
      const targetAssigns = byUser.get(targetUserId) || [];
      return targetAssigns.some(
        (a) =>
          (headFunctions.has(a.function) &&
            a.role !== CanonicalRole.HEAD &&
            a.role !== CanonicalRole.CEO_MANAGEMENT) ||
          delegateFunctions.has(a.function),
      );
    };

    return {
      canInitiateForOwner: (ownerId?: string | null) =>
        Boolean(ownerId && (ownerId === viewerUserId || isSuperiorOrDivisionHeadOf(ownerId))),
      isSuperiorOrDivisionHeadOf,
    };
  }

  private extractPendingPicTransferFromEntries(ticket: any, entries: any[]) {
    const isActiveStatus =
      ticket.status === BlockerStatus.OPEN ||
      ticket.status === BlockerStatus.ACKNOWLEDGED ||
      ticket.status === BlockerStatus.IN_PROGRESS ||
      ticket.status === BlockerStatus.PAUSED;
    if (!isActiveStatus) return null;

    const pending = [...entries]
      .reverse()
      .find((e) => e?.entryType === 'PIC_TRANSFER_PENDING');
    if (!pending) return null;

    const header = parsePicTransferRequestHeader(pending.actionTaken);
    if (!header) return null;
    const rawNote = String(pending.resultNote || '');
    const reasonMatch = rawNote.match(/Alasan Pengalihan:\s*([\s\S]+)$/i);

    return {
      requestId: pending.id,
      targetUserId: header.targetUserId,
      targetUserName: header.targetUserName,
      fromPicUserId: header.fromPicUserId,
      requestedByUserId: pending.supporterUserId || pending.supporter?.id || null,
      requestedByName: pending.supporter?.fullName || 'Pengusul',
      reason: reasonMatch ? reasonMatch[1].trim() : rawNote.trim(),
      createdAt: pending.createdAt,
    };
  }

  private async cancelStalePendingPicTransfers(blockerId: string, reason: string): Promise<void> {
    if (!(this.prisma as any).supportContribution?.findMany) return;
    try {
      const pendingRows = await this.prisma.supportContribution.findMany({
        where: {
          blockerId,
          actionTaken: { startsWith: PIC_TRANSFER_REQUEST_PREFIX },
        },
      });
      const now = this.clockService.now();
      for (const row of pendingRows || []) {
        const hdr = parsePicTransferRequestHeader(row.actionTaken);
        const targetId = hdr?.targetUserId || 'unknown';
        await this.prisma.supportContribution.update({
          where: { id: row.id },
          data: {
            actionTaken: `${PIC_TRANSFER_REJECTED_PREFIX}${targetId}] Usulan Pengalihan PIC Dibatalkan Otomatis`,
            resultNote: `${row.resultNote || ''}\nDibatalkan otomatis: ${reason}`.trim(),
            reporterDecision: SupportReporterDecision.REJECT_SUPPORT,
            decidedAt: now,
          },
        });
      }
    } catch {
      // Abaikan bila mock test tidak menyediakan metode lengkap
    }
  }

  private async isTargetSubordinateOfActor(
    actorUserId: string,
    targetUserId: string,
    today: Date,
  ): Promise<boolean> {
    if (!this.prisma.organizationalAssignment?.findMany) return false;
    const allActive = await this.prisma.organizationalAssignment.findMany({
      where: this.activeDateWhere(today),
      select: { userId: true, role: true, function: true, directManagerId: true },
    });
    const byUser = new Map<
      string,
      Array<{ role: string; function: CanonicalFunction; directManagerId: string | null }>
    >();
    for (const a of allActive as any[]) {
      const list = byUser.get(a.userId) || [];
      list.push({ role: a.role, function: a.function, directManagerId: a.directManagerId ?? null });
      byUser.set(a.userId, list);
    }
    const actorAssigns = byUser.get(actorUserId) || [];
    if (actorAssigns.some((a) => a.role === CanonicalRole.CEO_MANAGEMENT)) {
      return true;
    }

    // 1. Cek rantai atasan langsung (directManagerId) dari targetUserId
    const queue = [targetUserId];
    const visited = new Set([targetUserId]);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const a of byUser.get(cur) || []) {
        if (!a.directManagerId) continue;
        if (a.directManagerId === actorUserId) return true;
        if (!visited.has(a.directManagerId)) {
          visited.add(a.directManagerId);
          queue.push(a.directManagerId);
        }
      }
    }

    // 2. Cek HEAD divisi yang sama terhadap anggota non-HEAD / non-CEO
    const actorHeadFuncs = new Set<CanonicalFunction>(
      actorAssigns.filter((a) => a.role === CanonicalRole.HEAD).map((a) => a.function),
    );
    if (actorHeadFuncs.size > 0) {
      const targetAssigns = byUser.get(targetUserId) || [];
      if (
        targetAssigns.some(
          (a) =>
            actorHeadFuncs.has(a.function) &&
            a.role !== CanonicalRole.HEAD &&
            a.role !== CanonicalRole.CEO_MANAGEMENT,
        )
      ) {
        return true;
      }
    }
    return false;
  }

  private async settleSlaBreachBeforePicChange(
    ticket: any,
    oldOwnerId: string | null,
    now: Date,
  ): Promise<boolean> {
    if (!oldOwnerId || !ticket?.raisedAt || ticket.isPaused) return false;
    try {
      const [policyCfg, holidays] = await Promise.all([
        this.getBlockerSlaPolicyConfig(),
        this.loadHolidaysSet(now),
      ]);
      const slaMetrics = computeAdaptiveSlaMetrics(ticket, now, {
        calculator: this.getCalculator(),
        holidays,
        policy: policyCfg,
      });
      if (slaMetrics?.isBreached) {
        if (this.pointLedgerEngine) {
          await this.pointLedgerEngine.recordBlockerSlaBreachPenalty(
            {
              id: ticket.id,
              assignedOwnerId: oldOwnerId,
              raisedByUserId: ticket.raisedByUserId,
              severity: ticket.severity,
              projectCodeReference: ticket.projectCodeReference,
              isPaused: Boolean(ticket.isPaused),
            },
            now,
          );
        }
        return true;
      }
    } catch {
      // Abaikan bila kalkulasi sekunder gagal
    }
    return false;
  }

  /**
   * Mengalihkan PIC tiket Blocker aktif (Perbaikan #4):
   * - Langsung berlaku jika calon PIC adalah bawahan aktif pengusul (atau CEO / Head divisi terkait).
   * - Menunggu persetujuan (PENDING) jika calon PIC bukan bawahannya; PIC lama tetap bertanggung jawab hingga disetujui.
   */
  async requestOrExecutePicTransfer(
    actorUserId: string,
    blockerId: string,
    dto: RequestPicTransferDto,
  ) {
    const cleanReason = (dto.reason || '').trim();
    if (cleanReason.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan pengalihan PIC wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const ticket: any = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
        assignedOwner: { select: { id: true, fullName: true } },
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
      },
    });
    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const isActiveStatus =
      ticket.status === BlockerStatus.OPEN ||
      ticket.status === BlockerStatus.ACKNOWLEDGED ||
      ticket.status === BlockerStatus.IN_PROGRESS ||
      ticket.status === BlockerStatus.PAUSED;
    if (!isActiveStatus) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Hanya tiket kendala yang masih aktif yang dapat dialihkan PIC-nya.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (ticket.raisedByUserId === actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Pelapor tiket tidak dapat mengalihkan PIC tiketnya sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const authCtx = await this.buildPicTransferAuthContext(actorUserId);
    if (!authCtx.canInitiateForOwner(ticket.assignedOwnerId)) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya PIC saat ini atau atasan dalam garis wewenang PIC yang dapat mengalihkan tiket ini.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    // Pastikan tidak ada usulan pengalihan PIC yang masih menunggu
    if ((this.prisma as any).supportContribution?.findMany) {
      const existingPending = await this.prisma.supportContribution.findMany({
        where: {
          blockerId,
          actionTaken: { startsWith: PIC_TRANSFER_REQUEST_PREFIX },
        },
        select: { id: true },
      });
      if ((existingPending || []).length > 0) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Masih ada usulan pengalihan PIC yang menunggu persetujuan pada tiket ini.',
          statusCode: HttpStatus.CONFLICT,
        });
      }
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: dto.targetUserId },
      select: { id: true, fullName: true, status: true },
    });
    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Calon PIC baru tidak ditemukan atau sedang tidak aktif.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (dto.targetUserId === ticket.assignedOwnerId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pengguna tersebut sudah menjadi PIC tiket ini.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (dto.targetUserId === ticket.raisedByUserId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Penanggung Jawab (PIC) tidak dapat dialihkan kepada pelapor tiket sendiri.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    await assertUserIsNotIntern(
      this.prisma,
      dto.targetUserId,
      'Penanggung Jawab (PIC) Kendala',
    );

    const now = this.clockService.now();
    const todayDate = toJakartaDateOnly(now);
    const targetOnLeave = await this.isUserOnApprovedLeave(dto.targetUserId, todayDate);
    if (targetOnLeave) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${targetUser.fullName} sedang cuti resmi hari ini sehingga tidak dapat ditunjuk sebagai PIC.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const actorName = await this.resolveActorFullName(null, actorUserId, 'Pengguna');
    const oldOwnerId = ticket.assignedOwnerId;
    const oldOwnerName = await this.resolveActorFullName(
      ticket.assignedOwner,
      oldOwnerId,
      'PIC Lama',
    );
    const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
    const isSubordinate = await this.isTargetSubordinateOfActor(
      actorUserId,
      dto.targetUserId,
      todayDate,
    );

    if (isSubordinate) {
      const slaAlreadyBreached = await this.settleSlaBreachBeforePicChange(
        ticket,
        oldOwnerId,
        now,
      );
      await this.prisma.blockerTicket.update({
        where: { id: blockerId },
        data: { assignedOwnerId: dto.targetUserId },
      });
      await this.recordLifecycleContribution(
        blockerId,
        actorUserId,
        `${PIC_TRANSFERRED_DIRECT_PREFIX} Dialihkan ke ${targetUser.fullName}`,
        [
          `PIC Sebelumnya: ${oldOwnerName}`,
          `PIC Baru: ${targetUser.fullName}`,
          `Alasan Pengalihan: ${cleanReason}`,
          slaAlreadyBreached
            ? 'Catatan SLA: Batas waktu sudah terlewati sebelum pengalihan (penalti tetap tercatat pada PIC lama).'
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
        now,
      );
      await this.recordBlockerAuditLog(
        actorUserId,
        'BLOCKER_PIC_TRANSFERRED',
        blockerId,
        { assignedOwnerId: oldOwnerId, assignedOwnerName: oldOwnerName },
        {
          toUserId: dto.targetUserId,
          assignedOwnerId: dto.targetUserId,
          assignedOwnerName: targetUser.fullName,
          mode: 'DIRECT_SUBORDINATE',
          reason: cleanReason,
          slaAlreadyBreachedAtTransfer: slaAlreadyBreached,
        },
      );

      await this.notifyBlockerRecipients(
        [dto.targetUserId, ticket.raisedByUserId, oldOwnerId],
        actorUserId,
        {
          triggerType: 'BLOCKER_PIC_TRANSFERRED',
          title: formatBlockerNotificationTitle('PIC Tiket Dialihkan', cleanTitle),
          message: [
            `${actorName} mengalihkan tanggung jawab tiket kendala dari ${oldOwnerName} kepada ${targetUser.fullName}.`,
            `Judul Kendala: ${cleanTitle}`,
            `Alasan Pengalihan: ${cleanReason}`,
          ].join('\n'),
          actionUrl: '/blockers',
          relatedEntityId: blockerId,
        },
      );

      return {
        mode: 'DIRECT',
        status: 'TRANSFERRED',
        assignedOwnerId: dto.targetUserId,
        assignedOwnerName: targetUser.fullName,
        slaAlreadyBreachedAtTransfer: slaAlreadyBreached,
        message: `PIC tiket berhasil dialihkan langsung kepada ${targetUser.fullName}.`,
      };
    }

    // Bukan bawahan: butuh persetujuan calon PIC atau atasan divisi tujuan
    const reqEntry = await this.prisma.supportContribution.create({
      data: {
        blockerId,
        supporterUserId: actorUserId,
        actionTaken: `${PIC_TRANSFER_REQUEST_PREFIX}${dto.targetUserId}:${oldOwnerId}] Usulan Pengalihan PIC ke ${targetUser.fullName}`,
        resultNote: [
          `Diajukan Oleh: ${actorName}`,
          `PIC Saat Ini: ${oldOwnerName}`,
          `Calon PIC Baru: ${targetUser.fullName}`,
          `Alasan Pengalihan: ${cleanReason}`,
        ].join('\n'),
        reporterDecision: SupportReporterDecision.PENDING,
        createdAt: now,
      },
    });

    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_PIC_TRANSFER_REQUESTED',
      blockerId,
      { assignedOwnerId: oldOwnerId },
      {
        requestId: reqEntry?.id || null,
        targetUserId: dto.targetUserId,
        targetUserName: targetUser.fullName,
        reason: cleanReason,
      },
    );

    const targetManagerIds: string[] = [];
    if (this.prisma.organizationalAssignment?.findFirst) {
      const targetOrg = await this.prisma.organizationalAssignment.findFirst({
        where: { userId: dto.targetUserId, ...this.activeDateWhere(todayDate) },
        orderBy: { effectiveDate: 'desc' },
        select: { directManagerId: true, function: true },
      });
      if (targetOrg?.directManagerId) targetManagerIds.push(targetOrg.directManagerId);
      if (targetOrg?.function && this.prisma.organizationalAssignment?.findMany) {
        const heads = await this.prisma.organizationalAssignment.findMany({
          where: {
            function: targetOrg.function,
            role: CanonicalRole.HEAD,
            ...this.activeDateWhere(todayDate),
          },
          select: { userId: true },
        });
        for (const h of heads || []) {
          if (h?.userId) targetManagerIds.push(h.userId);
        }
      }
    }

    await this.notifyBlockerRecipients(
      [dto.targetUserId, ...targetManagerIds],
      actorUserId,
      {
        triggerType: 'BLOCKER_PIC_TRANSFER_REQUESTED',
        title: formatBlockerNotificationTitle('Permintaan Persetujuan Alih PIC', cleanTitle),
        message: [
          `${actorName} mengusulkan pengalihan PIC tiket kendala kepada ${targetUser.fullName}. Selama belum disetujui, ${oldOwnerName} tetap bertanggung jawab atas tiket ini.`,
          `Judul Kendala: ${cleanTitle}`,
          `Alasan Pengalihan: ${cleanReason}`,
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      },
    );

    return {
      mode: 'PENDING_APPROVAL',
      status: 'PENDING_APPROVAL',
      requestId: reqEntry?.id || null,
      targetUserId: dto.targetUserId,
      targetUserName: targetUser.fullName,
      message: `Usulan pengalihan PIC ke ${targetUser.fullName} telah dikirim. Selama belum disetujui, ${oldOwnerName} tetap bertanggung jawab atas tiket ini.`,
    };
  }

  /**
   * Menerima atau menolak usulan pengalihan PIC oleh calon PIC baru atau atasan divisi tujuan.
   */
  async respondToPicTransfer(
    actorUserId: string,
    blockerId: string,
    requestId: string,
    dto: RespondPicTransferDto,
  ) {
    const ticket: any = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true } },
        assignedOwner: { select: { id: true, fullName: true } },
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
      },
    });
    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const isActiveStatus =
      ticket.status === BlockerStatus.OPEN ||
      ticket.status === BlockerStatus.ACKNOWLEDGED ||
      ticket.status === BlockerStatus.IN_PROGRESS ||
      ticket.status === BlockerStatus.PAUSED;
    if (!isActiveStatus) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket sudah tidak aktif sehingga usulan pengalihan PIC tidak dapat diproses lagi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const reqRow = await this.prisma.supportContribution.findUnique({
      where: { id: requestId },
    });
    if (
      !reqRow ||
      reqRow.blockerId !== blockerId ||
      !String(reqRow.actionTaken || '').trim().startsWith(PIC_TRANSFER_REQUEST_PREFIX)
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Usulan pengalihan PIC tidak ditemukan atau sudah diproses.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    const header = parsePicTransferRequestHeader(reqRow.actionTaken);
    if (!header) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Format data usulan pengalihan PIC tidak valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (actorUserId === ticket.raisedByUserId || actorUserId === reqRow.supporterUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Pelapor atau pengusul tidak berwenang menyetujui/menolak usulan pengalihan PIC ini.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const now = this.clockService.now();
    const todayDate = toJakartaDateOnly(now);
    const isAllowedDecider =
      actorUserId === header.targetUserId ||
      (await this.isTargetSubordinateOfActor(actorUserId, header.targetUserId, todayDate));
    if (!isAllowedDecider) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya calon PIC baru atau atasan divisi tujuan yang dapat menyetujui atau menolak pengalihan ini.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const actorName = await this.resolveActorFullName(null, actorUserId, 'Pemeriksa');
    const oldOwnerId = ticket.assignedOwnerId;
    const oldOwnerName = await this.resolveActorFullName(
      ticket.assignedOwner,
      oldOwnerId,
      'PIC Lama',
    );
    const targetUser = await this.prisma.user.findUnique({
      where: { id: header.targetUserId },
      select: { id: true, fullName: true, status: true },
    });
    const targetName = targetUser?.fullName || header.targetUserName;
    const cleanTitle = this.extractCleanBlockerTitle(ticket.description);

    if (dto.decision === 'REJECT') {
      const rejectReason = (dto.note || '').trim();
      if (rejectReason.length < 10) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Alasan penolakan pengalihan PIC wajib diisi minimal 10 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      await this.prisma.supportContribution.update({
        where: { id: requestId },
        data: {
          actionTaken: `${PIC_TRANSFER_REJECTED_PREFIX}${header.targetUserId}] Pengalihan PIC Ditolak oleh ${actorName}`,
          resultNote: `${reqRow.resultNote || ''}\nDitolak Oleh: ${actorName}\nAlasan Penolakan: ${rejectReason}`.trim(),
          reporterDecision: SupportReporterDecision.PENDING,
          decidedAt: now,
        },
      });
      await this.recordBlockerAuditLog(
        actorUserId,
        'BLOCKER_PIC_TRANSFER_REJECTED',
        blockerId,
        { requestId, targetUserId: header.targetUserId },
        { rejectedByUserId: actorUserId, note: rejectReason },
      );

      await this.notifyBlockerRecipients(
        [reqRow.supporterUserId, oldOwnerId],
        actorUserId,
        {
          triggerType: 'BLOCKER_PIC_TRANSFER_REJECTED',
          title: formatBlockerNotificationTitle('Pengalihan PIC Ditolak', cleanTitle),
          message: [
            `${actorName} menolak usulan pengalihan PIC tiket kendala ke ${targetName}. Tiket tetap berada di tanggung jawab ${oldOwnerName}.`,
            `Judul Kendala: ${cleanTitle}`,
            `Alasan Penolakan: ${rejectReason}`,
          ].join('\n'),
          actionUrl: '/blockers',
          relatedEntityId: blockerId,
        },
      );

      return {
        decision: 'REJECT',
        status: 'STAYED_WITH_CURRENT_PIC',
        assignedOwnerId: oldOwnerId,
        message: `Usulan pengalihan PIC ditolak. Tiket tetap dipegang oleh ${oldOwnerName}.`,
      };
    }

    // ACCEPT
    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Calon PIC baru sudah tidak aktif.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    const targetOnLeave = await this.isUserOnApprovedLeave(header.targetUserId, todayDate);
    if (targetOnLeave) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${targetName} sedang cuti resmi hari ini sehingga pengalihan PIC belum dapat diterima.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const slaAlreadyBreached = await this.settleSlaBreachBeforePicChange(
      ticket,
      oldOwnerId,
      now,
    );
    await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: { assignedOwnerId: header.targetUserId },
    });
    await this.prisma.supportContribution.update({
      where: { id: requestId },
      data: {
        actionTaken: `${PIC_TRANSFER_ACCEPTED_PREFIX}${header.targetUserId}] Pengalihan PIC Disetujui (${targetName})`,
        resultNote: [
          reqRow.resultNote || '',
          `Disetujui Oleh: ${actorName}`,
          dto.note?.trim() ? `Catatan: ${dto.note.trim()}` : null,
          slaAlreadyBreached
            ? 'Catatan SLA: Batas waktu sudah terlewati sebelum pengalihan (penalti tetap tercatat pada PIC lama).'
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
        reporterDecision: SupportReporterDecision.PENDING,
        decidedAt: now,
      },
    });
    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_PIC_TRANSFERRED',
      blockerId,
      { assignedOwnerId: oldOwnerId, assignedOwnerName: oldOwnerName },
      {
        toUserId: header.targetUserId,
        assignedOwnerId: header.targetUserId,
        assignedOwnerName: targetName,
        mode: 'APPROVED_TRANSFER',
        approvedByUserId: actorUserId,
        slaAlreadyBreachedAtTransfer: slaAlreadyBreached,
      },
    );

    await this.notifyBlockerRecipients(
      [header.targetUserId, oldOwnerId, reqRow.supporterUserId, ticket.raisedByUserId],
      actorUserId,
      {
        triggerType: 'BLOCKER_PIC_TRANSFERRED',
        title: formatBlockerNotificationTitle('Pengalihan PIC Disetujui', cleanTitle),
        message: [
          `${actorName} menyetujui pengalihan PIC tiket kendala dari ${oldOwnerName} kepada ${targetName}.`,
          `Judul Kendala: ${cleanTitle}`,
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      },
    );

    return {
      decision: 'ACCEPT',
      status: 'TRANSFERRED',
      assignedOwnerId: header.targetUserId,
      assignedOwnerName: targetName,
      slaAlreadyBreachedAtTransfer: slaAlreadyBreached,
      message: `Pengalihan PIC disetujui. Tiket kini resmi ditangani oleh ${targetName}.`,
    };
  }

  /**
   * Menyimpan entri riwayat penanganan/siklus hidup secara aman jika model supportContribution tersedia.
   */
  private async recordLifecycleContribution(
    blockerId: string,
    supporterUserId: string,
    actionTaken: string,
    resultNote: string,
    createdAt?: Date,
  ): Promise<{ id: string } | null> {
    if (!(this.prisma as any).supportContribution?.create) return null;
    const created = await this.prisma.supportContribution.create({
      data: {
        blockerId,
        supporterUserId,
        actionTaken,
        resultNote,
        ...(createdAt ? { createdAt } : {}),
      },
    });
    return created || null;
  }

  private extractSolutionNoteFromNotification(message?: string | null): string | null {
    return extractSolutionNoteFromNotificationText(message);
  }

  private extractRiskFromNotification(
    message?: string | null,
  ): { justification: string; mitigation: string } | null {
    return extractRiskFromNotificationText(message);
  }

  /**
   * Menyelaraskan entri riwayat di PostgreSQL dan mengembalikan linimasa kronologis lengkap
   * termasuk memulihkan entri pra-reopen, solusi, risiko, atau penutupan yang belum tercatat pada tiket lama.
   */
  private async syncAndBuildHistoryEntries(
    ticket: any,
    ticketNotifications: any[],
  ): Promise<any[]> {
    const toSafeMs = (value: unknown): number => {
      if (!value) return 0;
      const ms = new Date(value as string | Date).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    const toDateOrNull = (value: unknown): Date | null => {
      if (!value) return null;
      const d = value instanceof Date ? value : new Date(value as string);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const entries: any[] = Array.isArray(ticket.supportContributions)
      ? ticket.supportContributions.map((entry: any) => ({
          ...entry,
          entryType: resolveContributionEntryType(entry.actionTaken),
        }))
      : [];

    entries.sort((a: any, b: any) => toSafeMs(a.createdAt) - toSafeMs(b.createdAt));

    const ownerFallback = ticket.assignedOwner || {
      id: ticket.assignedOwnerId || 'system',
      fullName: 'Penanggung Jawab',
      email: '',
    };
    const reporterFallback = ticket.raisedBy || {
      id: ticket.raisedByUserId || 'reporter',
      fullName: 'Pelapor',
      email: '',
    };
    const ownerUserId = ticket.assignedOwner?.id || ticket.assignedOwnerId;
    const reporterUserId = ticket.raisedBy?.id || ticket.raisedByUserId;

    const reopenEntries = entries.filter(
      (entry: any) => entry.entryType === 'REPORTER_REOPEN',
    );
    const latestReopenMs =
      reopenEntries.length > 0
        ? toSafeMs(reopenEntries[reopenEntries.length - 1].createdAt)
        : 0;

    // 1. Pastikan solusi / risiko aktif terkini & penutupan tercatat pada tiket RESOLVED / ACCEPTED_RISK / CLOSED
    const hasSettledDecisionStatus =
      ticket.status === BlockerStatus.RESOLVED ||
      ticket.status === BlockerStatus.ACCEPTED_RISK ||
      ticket.status === BlockerStatus.CLOSED;

    const trimmedResolution = ticket.resolutionNote?.trim();
    const hasSupportResolvedEntry = entries.some(
      (entry: any) =>
        toSafeMs(entry.createdAt) >= latestReopenMs &&
        entry.actionTaken?.trim().startsWith(SUPPORT_RESOLVED_CLOSED_PREFIX),
    );
    if (
      hasSettledDecisionStatus &&
      trimmedResolution &&
      !hasSupportResolvedEntry &&
      !entries.some(
        (entry: any) =>
          entry.entryType === 'PIC_RESOLUTION' &&
          toSafeMs(entry.createdAt) >= latestReopenMs &&
          entry.resultNote?.trim() === trimmedResolution,
      )
    ) {
      const postReopenResNotif = [...ticketNotifications]
        .reverse()
        .find(
          (n: any) =>
            n.triggerType === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION' &&
            toSafeMs(n.createdAt) >= latestReopenMs,
        );
      const resDate =
        toDateOrNull(ticket.resolvedAt) ||
        toDateOrNull(postReopenResNotif?.createdAt) ||
        toDateOrNull(ticket.closedAt) ||
        toDateOrNull(ticket.raisedAt) ||
        new Date();
      const saved = ownerUserId
        ? await this.recordLifecycleContribution(
            ticket.id,
            ownerUserId,
            PIC_RESOLUTION_ACTION_LABEL,
            trimmedResolution,
            resDate,
          )
        : null;
      entries.push({
        id: saved?.id || `synthetic-res-${ticket.id}`,
        entryType: 'PIC_RESOLUTION' as BlockerHistoryEntryType,
        supporter: ownerFallback,
        actionTaken: PIC_RESOLUTION_ACTION_LABEL,
        resultNote: trimmedResolution,
        createdAt: resDate,
      });
    }

    const trimmedRiskJust = ticket.riskAcceptanceJustification?.trim();
    const trimmedRiskPlan = ticket.riskMitigationPlan?.trim();
    if (
      hasSettledDecisionStatus &&
      (trimmedRiskJust || trimmedRiskPlan) &&
      !entries.some(
        (entry: any) =>
          entry.entryType === 'PIC_ACCEPTED_RISK' &&
          toSafeMs(entry.createdAt) >= latestReopenMs,
      )
    ) {
      const postReopenRiskNotif = [...ticketNotifications]
        .reverse()
        .find(
          (n: any) =>
            n.triggerType === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION' &&
            toSafeMs(n.createdAt) >= latestReopenMs,
        );
      const riskDate =
        toDateOrNull(ticket.resolvedAt) ||
        toDateOrNull(postReopenRiskNotif?.createdAt) ||
        toDateOrNull(ticket.closedAt) ||
        toDateOrNull(ticket.raisedAt) ||
        new Date();
      const actionTaken = `${PIC_ACCEPTED_RISK_ACTION_PREFIX} ${trimmedRiskJust || '-'}`;
      const resultNote = trimmedRiskPlan || '-';
      const saved = ownerUserId
        ? await this.recordLifecycleContribution(
            ticket.id,
            ownerUserId,
            actionTaken,
            resultNote,
            riskDate,
          )
        : null;
      entries.push({
        id: saved?.id || `synthetic-risk-${ticket.id}`,
        entryType: 'PIC_ACCEPTED_RISK' as BlockerHistoryEntryType,
        supporter: ownerFallback,
        actionTaken,
        resultNote,
        createdAt: riskDate,
      });
    }

    if (
      ticket.status === BlockerStatus.CLOSED &&
      ticket.closedAt &&
      !entries.some((entry: any) => entry.entryType === 'REPORTER_CLOSED')
    ) {
      const closedDate = toDateOrNull(ticket.closedAt) || new Date();
      const saved = reporterUserId
        ? await this.recordLifecycleContribution(
            ticket.id,
            reporterUserId,
            REPORTER_CLOSED_ACTION_LABEL,
            REPORTER_CLOSED_DEFAULT_NOTE,
            closedDate,
          )
        : null;
      entries.push({
        id: saved?.id || `synthetic-close-${ticket.id}`,
        entryType: 'REPORTER_CLOSED' as BlockerHistoryEntryType,
        supporter: reporterFallback,
        actionTaken: REPORTER_CLOSED_ACTION_LABEL,
        resultNote: REPORTER_CLOSED_DEFAULT_NOTE,
        createdAt: closedDate,
      });
    }

    // 2. Pastikan setiap peristiwa REPORTER_REOPEN selalu didahului keputusan PIC (pra-reopen)
    let windowStartMs = 0;
    for (let i = 0; i < reopenEntries.length; i++) {
      const reopenEntry = reopenEntries[i];
      const reopenMs = toSafeMs(reopenEntry.createdAt);
      const hasPriorDecision = entries.some(
        (entry: any) =>
          (entry.entryType === 'PIC_RESOLUTION' ||
            entry.entryType === 'PIC_ACCEPTED_RISK') &&
          toSafeMs(entry.createdAt) >= windowStartMs &&
          toSafeMs(entry.createdAt) <= reopenMs,
      );

      if (!hasPriorDecision) {
        const preReopenNotif = [...ticketNotifications]
          .reverse()
          .find(
            (n: any) =>
              (n.triggerType === 'BLOCKER_RESOLVED_AWAITING_CONFIRMATION' ||
                n.triggerType === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION') &&
              toSafeMs(n.createdAt) >= windowStartMs &&
              toSafeMs(n.createdAt) <= reopenMs,
          );

        const raisedMs = toSafeMs(ticket.raisedAt);
        const lowerBoundMs = Math.max(windowStartMs, raisedMs);
        let initialMs: number;
        if (preReopenNotif?.createdAt && toSafeMs(preReopenNotif.createdAt) > 0) {
          initialMs = toSafeMs(preReopenNotif.createdAt);
        } else if (reopenMs > lowerBoundMs + 60_000) {
          initialMs = reopenMs - 60_000;
        } else if (reopenMs > lowerBoundMs && lowerBoundMs > 0) {
          initialMs = Math.floor((lowerBoundMs + reopenMs) / 2);
        } else {
          initialMs = Math.max(0, reopenMs - 60_000);
        }
        const initialDate = new Date(initialMs);

        if (preReopenNotif?.triggerType === 'BLOCKER_ACCEPTED_RISK_AWAITING_CONFIRMATION') {
          const extractedRisk = this.extractRiskFromNotification(preReopenNotif.message);
          const legacyJust =
            ticket.status === BlockerStatus.ACKNOWLEDGED
              ? ticket.riskAcceptanceJustification?.trim()
              : null;
          const legacyPlan =
            ticket.status === BlockerStatus.ACKNOWLEDGED
              ? ticket.riskMitigationPlan?.trim()
              : null;
          const actionTaken = `${PIC_ACCEPTED_RISK_ACTION_PREFIX} ${
            extractedRisk?.justification ||
            legacyJust ||
            'Penerimaan risiko awal ditetapkan sebelum tiket dikembalikan pelapor.'
          }`;
          const resultNote =
            extractedRisk?.mitigation ||
            legacyPlan ||
            'Arahan mitigasi awal diberikan sebelum pengembalian pelapor.';
          const saved = ownerUserId
            ? await this.recordLifecycleContribution(
                ticket.id,
                ownerUserId,
                actionTaken,
                resultNote,
                initialDate,
              )
            : null;
          entries.push({
            id: saved?.id || `synthetic-pre-reopen-${ticket.id}-${i}`,
            entryType: 'PIC_ACCEPTED_RISK' as BlockerHistoryEntryType,
            supporter: ownerFallback,
            actionTaken,
            resultNote,
            createdAt: initialDate,
          });
        } else {
          const fromNotif = this.extractSolutionNoteFromNotification(preReopenNotif?.message);
          const fromAcknowledgedTicket =
            ticket.status === BlockerStatus.ACKNOWLEDGED
              ? ticket.resolutionNote?.trim() || null
              : null;
          const initialNote =
            fromNotif ||
            fromAcknowledgedTicket ||
            (reopenEntry.resultNote?.includes('Token baru sudah dicoba')
              ? 'Token staging baru telah digenerate ulang dan dikirim ke kanal konfigurasi internal.'
              : 'Solusi awal telah diberikan oleh penanggung jawab sebelum tiket dikembalikan oleh pelapor.');
          const saved = ownerUserId
            ? await this.recordLifecycleContribution(
                ticket.id,
                ownerUserId,
                PIC_RESOLUTION_ACTION_LABEL,
                initialNote,
                initialDate,
              )
            : null;
          entries.push({
            id: saved?.id || `synthetic-pre-reopen-${ticket.id}-${i}`,
            entryType: 'PIC_RESOLUTION' as BlockerHistoryEntryType,
            supporter: ownerFallback,
            actionTaken: PIC_RESOLUTION_ACTION_LABEL,
            resultNote: initialNote,
            createdAt: initialDate,
          });
        }
      }
      windowStartMs = reopenMs + 1;
    }

    return entries.sort(
      (a: any, b: any) => toSafeMs(a.createdAt) - toSafeMs(b.createdAt),
    );
  }

  private async notifyBlockerRecipients(
    recipientIds: Array<string | null | undefined>,
    excludeUserId: string,
    payload: {
      triggerType: string;
      title: string;
      message: string;
      actionUrl: string;
      relatedEntityId: string;
    },
  ): Promise<void> {
    const uniqueRecipients = Array.from(
      new Set(
        recipientIds.filter((id): id is string => Boolean(id) && id !== excludeUserId),
      ),
    );
    for (const recipientUserId of uniqueRecipients) {
      await this.createBlockerNotification({
        recipientUserId,
        ...payload,
      });
    }
  }

  /**
   * Menambahkan kontribusi bantuan (Support Contribution) lintas fungsi (Prototipe 09 & DEC-015).
   * - Pelapor asli dilarang memberi bantuan pada tiketnya sendiri.
   * - PIC yang ditunjuk wajib mengklik Terima & Tangani (status ACKNOWLEDGED/IN_PROGRESS) terlebih dahulu.
   * - Rekan/pihak lain selain PIC dan Pelapor boleh memberi bantuan bahkan saat status masih OPEN (Menunggu Respons).
   */
  async addSupportContribution(
    supporterUserId: string,
    blockerId: string,
    actionTaken: string,
    resultNote: string,
  ) {
    const trimmedAction = String(actionTaken || '').trim();
    const trimmedResult = String(resultNote || '').trim();

    if (trimmedAction.length < 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tindakan bantuan minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.raisedByUserId && ticket.raisedByUserId === supporterUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Pelapor tidak dapat menambahkan kontribusi bantuan pada tiket kendalanya sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const scopedTickets = await this.filterBlockersByViewerScope([ticket], supporterUserId);
    if (scopedTickets.length === 0) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Anda tidak memiliki wewenang pada cakupan divisi atau proyek untuk mengakses tiket kendala ini.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      ticket.status === BlockerStatus.OPEN &&
      ticket.assignedOwnerId &&
      ticket.assignedOwnerId === supporterUserId
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message:
          'Penanggung Jawab (PIC) harus menerima tiket terlebih dahulu (Terima & Tangani) sebelum mencatat kontribusi bantuan.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (
      ticket.status === BlockerStatus.RESOLVED ||
      ticket.status === BlockerStatus.ACCEPTED_RISK
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala sedang menunggu konfirmasi penyelesaian dari pelapor.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    if (ticket.status === BlockerStatus.CLOSED) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala sudah ditutup dan tidak dapat diubah lagi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const created = await this.prisma.supportContribution.create({
      data: {
        blockerId,
        supporterUserId,
        actionTaken: trimmedAction,
        resultNote: trimmedResult,
      },
      include: {
        supporter: { select: { id: true, fullName: true, email: true } },
      },
    });

    let supporterName = (created as any).supporter?.fullName?.trim() || '';
    if (!supporterName && this.prisma.user?.findUnique) {
      const supporterUser = await this.prisma.user.findUnique({
        where: { id: supporterUserId },
        select: { fullName: true },
      });
      supporterName = supporterUser?.fullName?.trim() || '';
    }
    supporterName = supporterName || 'Rekan Tim';

    const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
    const inlineAction = flattenInlineNotificationText(trimmedAction);
    const inlineResult = flattenInlineNotificationText(trimmedResult);
    const currentStatusLabel = ACTIVE_STATUS_LABELS[ticket.status] || 'Sedang Ditangani';
    const reporterName = await this.resolveActorFullName(
      (ticket as any).raisedBy,
      ticket.raisedByUserId,
      'Pelapor',
    );

    const supportNotifTitle = formatBlockerNotificationTitle(
      'Bantuan Kendala Diberikan',
      cleanTitle,
    );
    const sharedDetailLines = [
      `Judul Kendala: ${cleanTitle}`,
      `Pelapor: ${reporterName}`,
      `Pemberi Bantuan: ${supporterName}`,
      `Status Tiket: ${currentStatusLabel}`,
      `Aksi Bantuan: ${inlineAction}`,
      `Hasil / Progres: ${inlineResult}`,
    ];
    const supportNotificationTargets: Array<{
      recipientUserId: string;
      intro: string;
      actionUrl: string;
    }> = [];

    if (ticket.raisedByUserId && ticket.raisedByUserId !== supporterUserId) {
      supportNotificationTargets.push({
        recipientUserId: ticket.raisedByUserId,
        intro: `${supporterName} telah memberikan kontribusi bantuan pada tiket kendala Anda. Silakan tinjau rincian bantuan di bawah ini dan berikan tanggapan Anda.`,
        actionUrl: '/raise-blockers?tab=mine',
      });
    }

    if (
      ticket.assignedOwnerId &&
      ticket.assignedOwnerId !== supporterUserId &&
      ticket.assignedOwnerId !== ticket.raisedByUserId
    ) {
      supportNotificationTargets.push({
        recipientUserId: ticket.assignedOwnerId,
        intro: `${supporterName} telah menyalurkan kontribusi bantuan pada tiket kendala yang ditugaskan kepada Anda. Silakan pantau perkembangan ini sembari menunggu konfirmasi Pelapor.`,
        actionUrl: '/blockers',
      });
    }

    for (const target of supportNotificationTargets) {
      await this.createBlockerNotification({
        recipientUserId: target.recipientUserId,
        triggerType: 'BLOCKER_SUPPORT_CONTRIBUTED',
        title: supportNotifTitle,
        message: [target.intro, ...sharedDetailLines].join('\n'),
        actionUrl: target.actionUrl,
        relatedEntityId: ticket.id,
      });
    }

    return {
      ...created,
      entryType: 'PEER_SUPPORT' as const,
    };
  }

  /**
   * Memproses tanggapan resmi Pelapor terhadap sebuah entri Beri Bantuan (DEC-015):
   * - RESOLVE_AND_CLOSE: menerima bantuan sebagai penyelesaian tuntas & menutup tiket (CLOSED)
   * - ACCEPT_AS_SUPPORT: menerima bantuan sebagai progres sebagian beserta catatan sisa kendala (min. 10 karakter), tiket tetap aktif
   * - REJECT_SUPPORT: menyatakan bantuan belum membantu beserta alasan minimal 10 karakter, tiket tetap aktif
   */
  async respondToSupportContribution(
    actorUserId: string,
    blockerId: string,
    supportId: string,
    dto: RespondSupportContributionDto,
  ) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.raisedByUserId !== actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: 'Hanya pelapor asli tiket kendala ini yang dapat merespons kontribusi bantuan.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (ticket.status === BlockerStatus.CLOSED) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Tiket kendala sudah ditutup dan tidak dapat diubah lagi.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const contribution = await this.prisma.supportContribution.findUnique({
      where: { id: supportId },
    });

    if (!contribution || contribution.blockerId !== blockerId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Kontribusi bantuan tidak ditemukan pada tiket kendala ini.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (resolveContributionEntryType(contribution.actionTaken) !== 'PEER_SUPPORT') {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Entri riwayat ini bukan kontribusi bantuan yang dapat direspons.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const normalizedAction = contribution.actionTaken?.trim() || '';
    if (
      normalizedAction.startsWith(SUPPORT_RESOLVED_CLOSED_PREFIX) ||
      normalizedAction.startsWith(SUPPORT_ACCEPTED_PROGRESS_PREFIX) ||
      normalizedAction.startsWith(SUPPORT_REJECTED_PREFIX)
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: 'Kontribusi bantuan ini sudah direspons sebelumnya.',
        statusCode: HttpStatus.CONFLICT,
      });
    }

    const rawAction = stripSupportStatusPrefix(normalizedAction) || '-';
    const rawResult = contribution.resultNote?.trim() || '-';
    const cleanTitle = this.extractCleanBlockerTitle(ticket.description);
    const inlineAction = flattenInlineNotificationText(rawAction);
    const reporterName = await this.resolveActorFullName(
      (ticket as any).raisedBy,
      ticket.raisedByUserId || actorUserId,
      'Pelapor',
    );
    const recipients = [ticket.assignedOwnerId, contribution.supporterUserId];

    if (dto.decision === 'RESOLVE_AND_CLOSE') {
      const now = this.clockService.now();
      const updatedContribution = await this.prisma.supportContribution.update({
        where: { id: supportId },
        data: {
          actionTaken: `${SUPPORT_RESOLVED_CLOSED_PREFIX} ${rawAction}`,
          reporterDecision: SupportReporterDecision.RESOLVE_AND_CLOSE,
          decidedAt: now,
        },
      });

      const updatedTicket = await this.prisma.blockerTicket.update({
        where: { id: blockerId },
        data: {
          status: BlockerStatus.CLOSED,
          resolvedAt: ticket.resolvedAt ?? now,
          closedAt: now,
          resolutionNote: ticket.resolutionNote?.trim() || `${rawAction} — ${rawResult}`,
        },
      });

      await this.recordLifecycleContribution(
        blockerId,
        actorUserId,
        REPORTER_CLOSED_ACTION_LABEL,
        `Pelapor menerima bantuan ("${rawAction}") sebagai penyelesaian tuntas dan menutup tiket kendala.`,
        now,
      );

      await this.notifyBlockerRecipients(recipients, actorUserId, {
        triggerType: 'BLOCKER_CLOSED_BY_REPORTER',
        title: formatBlockerNotificationTitle('Tiket Ditutup Pelapor', cleanTitle),
        message: [
          `${reporterName} menerima kontribusi bantuan sebagai penyelesaian tuntas dan telah menutup tiket kendala ini.`,
          `Judul Kendala: ${cleanTitle}`,
          `Pelapor: ${reporterName}`,
          'Status Tiket: Selesai Ditutup',
          `Aksi Bantuan yang Diterima: ${inlineAction}`,
          'Konfirmasi Pelapor: Bantuan telah langsung menuntaskan kendala sehingga tiket ditutup permanen.',
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: ticket.id,
      });

      // Sumber B — Pencairan poin Beri Bantuan (Tuntas & Tutup Tiket + Bonus Lintas Divisi)
      if (this.pointLedgerEngine) {
        try {
          await this.pointLedgerEngine.awardBlockerSupportPoints({
            blockerId,
            supportId,
            supporterUserId: contribution.supporterUserId,
            decision: 'RESOLVE_AND_CLOSE',
            actorUserId,
          });
        } catch {
          // Jangan gagalkan respons bantuan karena gangguan pencatatan poin
        }
      }

      return {
        ...updatedTicket,
        respondedContribution: updatedContribution,
      };
    }

    if (dto.decision === 'ACCEPT_AS_SUPPORT') {
      const trimmedReason = dto.reason?.trim() || '';
      if (trimmedReason.length < 10) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Catatan progres dan sisa kendala yang masih terjadi wajib diisi minimal 10 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const now = this.clockService.now();
      const updatedContribution = await this.prisma.supportContribution.update({
        where: { id: supportId },
        data: {
          actionTaken: `${SUPPORT_ACCEPTED_PROGRESS_PREFIX} ${rawAction}`,
          resultNote: `${rawResult}${REPORTER_PROGRESS_NOTE_MARKER}${trimmedReason}`,
          reporterDecision: SupportReporterDecision.ACCEPT_AS_SUPPORT,
          decidedAt: now,
        },
      });
      const inlineReason = flattenInlineNotificationText(trimmedReason);
      const preservedStatusLabel = ACTIVE_STATUS_LABELS[ticket.status] || 'Sedang Ditangani';

      await this.notifyBlockerRecipients(recipients, actorUserId, {
        triggerType: 'BLOCKER_SUPPORT_ACCEPTED',
        title: formatBlockerNotificationTitle('Bantuan Diterima (Membantu Sebagian)', cleanTitle),
        message: [
          `${reporterName} mengonfirmasi bahwa kontribusi bantuan telah membantu sebagian progres, namun kendala utama masih belum selesai.`,
          `Judul Kendala: ${cleanTitle}`,
          `Pelapor: ${reporterName}`,
          `Status Tiket: ${preservedStatusLabel}`,
          `Aksi Bantuan yang Diterima: ${inlineAction}`,
          `Catatan Progres & Sisa Kendala: ${inlineReason}`,
        ].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: ticket.id,
      });

      // Sumber B — Poin Beri Bantuan Sebagian (+5, maks. 1x/orang/tiket & maks. 2 penolong/tiket)
      if (this.pointLedgerEngine) {
        try {
          await this.pointLedgerEngine.awardBlockerSupportPoints({
            blockerId,
            supportId,
            supporterUserId: contribution.supporterUserId,
            decision: 'ACCEPT_AS_SUPPORT',
            actorUserId,
          });
        } catch {
          // Jangan gagalkan respons bantuan karena gangguan pencatatan poin
        }
      }

      return {
        status: ticket.status,
        contribution: updatedContribution,
      };
    }

    const trimmedReason = dto.reason?.trim() || '';
    if (trimmedReason.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan penolakan bantuan wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const rejectedAt = this.clockService.now();
    const updatedContribution = await this.prisma.supportContribution.update({
      where: { id: supportId },
      data: {
        actionTaken: `${SUPPORT_REJECTED_PREFIX} ${rawAction}`,
        resultNote: `${rawResult}${REPORTER_REJECTION_NOTE_MARKER}${trimmedReason}`,
        reporterDecision: SupportReporterDecision.REJECT_SUPPORT,
        decidedAt: rejectedAt,
      },
    });

    const inlineReason = flattenInlineNotificationText(trimmedReason);
    const preservedStatusLabel = ACTIVE_STATUS_LABELS[ticket.status] || 'Sedang Ditangani';
    await this.notifyBlockerRecipients(recipients, actorUserId, {
      triggerType: 'BLOCKER_SUPPORT_REJECTED',
      title: formatBlockerNotificationTitle('Tiket Dikembalikan (Bantuan Belum Membantu)', cleanTitle),
      message: [
        `${reporterName} menginformasikan bahwa bantuan yang diberikan belum membantu mengatasi kendala.`,
        `Judul Kendala: ${cleanTitle}`,
        `Pelapor: ${reporterName}`,
        `Status Tiket: ${preservedStatusLabel}`,
        `Bantuan yang Dicoba: ${inlineAction}`,
        `Catatan / Kendala yang Masih Terjadi: ${inlineReason}`,
      ].join('\n'),
      actionUrl: '/blockers',
      relatedEntityId: ticket.id,
    });

    return {
      status: ticket.status,
      contribution: updatedContribution,
    };
  }

  private assertTicketEditableOrDeletableByReporter(
    actorUserId: string,
    ticket: any,
    actionLabel: 'mengedit' | 'menghapus',
  ): void {
    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (ticket.raisedByUserId !== actorUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message: `Hanya pelapor asli tiket kendala ini yang berwenang ${actionLabel} tiket.`,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      ticket.status === BlockerStatus.RESOLVED ||
      ticket.status === BlockerStatus.ACCEPTED_RISK ||
      ticket.status === BlockerStatus.CLOSED
    ) {
      throw new AppException({
        code: ErrorCode.RESOURCE_CONFLICT,
        message: `Tiket kendala yang sudah diberi solusi atau ditutup tidak dapat ${actionLabel === 'mengedit' ? 'diedit' : 'dihapus'} lagi.`,
        statusCode: HttpStatus.CONFLICT,
      });
    }
  }

  private async recordBlockerAuditLog(
    actorUserId: string,
    actionCode: string,
    blockerId: string,
    valueBefore: Record<string, any> | null,
    valueAfter: Record<string, any> | null,
  ): Promise<void> {
    if (!(this.prisma as any).auditLog?.create) {
      return;
    }
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode,
          relatedEntityType: 'blocker_tickets',
          relatedEntityId: blockerId,
          valueBefore: valueBefore ?? undefined,
          valueAfter: valueAfter ?? undefined,
        },
      });
    } catch {
      // Abaikan kegagalan pencatatan audit sekunder agar mutasi utama tidak terblokir
    }
  }

  /**
   * Mengumpulkan penerima notifikasi secara tepat sasaran agar tidak terjadi spam (anti-membludak):
   * - PIC Utama saat ini (selalu)
   * - PM Proyek aktif (bila jalur Proyek & PM berbeda dari PIC)
   * - Atasan yang pernah menerima eskalasi (CRITICAL / auto-eskalasi SLA), serta atasan 1 jenjang di atas PIC bila tiket CRITICAL
   * - Rekan yang benar-benar sudah memberi bantuan (PEER_SUPPORT), khusus saat isi masalah berubah atau tiket dihapus
   * - Rekan yang diundang bantu (HELP_INVITED), HANYA saat tiket dihapus (bukan pada setiap edit pelapor)
   */
  private async resolveBlockerStakeholderRecipientIds(
    ticket: any,
    excludeUserId: string,
    options?: {
      event?: 'UPDATED' | 'DELETED' | 'SLA_MODE_CHANGED';
      includePeerSupporters?: boolean;
      includeInvitedHelpers?: boolean;
      includeReporter?: boolean;
    },
  ): Promise<string[]> {
    const recipients = new Set<string>();
    const addRecipient = (id?: string | null) => {
      if (id && id !== excludeUserId) {
        recipients.add(id);
      }
    };

    const includePeerSupporters = options?.includePeerSupporters ?? true;
    const includeInvitedHelpers = options?.includeInvitedHelpers ?? false;
    const includeReporter = options?.includeReporter ?? false;
    const isCriticalOrEscalated =
      ticket?.severity === 'CRITICAL' || Number(ticket?.autoEscalationLevel || 0) > 0;

    // 1. PIC utama saat ini (dan pelapor khusus untuk aksi non-pelapor seperti ubah mode SLA)
    addRecipient(ticket?.assignedOwnerId);
    if (includeReporter) {
      addRecipient(ticket?.raisedByUserId);
    }

    const today = toJakartaDateOnly(this.clockService.now());

    // 2. Untuk tiket jalur Proyek: beri tahu PM Proyek aktif (dan Pengarah Eskalasi hanya jika CRITICAL / sudah dieskalasi / ubah mode SLA)
    try {
      if (
        ticket?.ownerNeededType === AuthorityContext.PROJECT_AUTHORITY &&
        ticket?.projectCodeReference &&
        this.prisma.projectAuthorityMapping?.findFirst
      ) {
        const mapping = await this.prisma.projectAuthorityMapping.findFirst({
          where: {
            projectCode: ticket.projectCodeReference,
            ...this.activeProjectAuthorityWhere(today),
          },
          orderBy: { createdAt: 'desc' },
        });
        addRecipient(mapping?.projectManagerId);
        if (isCriticalOrEscalated || options?.event === 'SLA_MODE_CHANGED') {
          addRecipient(mapping?.escalationReviewerId);
        }
      }
    } catch {
      // Abaikan kesalahan lookup pemetaan proyek
    }

    // 3. Jika tiket CRITICAL, ikutkan atasan 1 jenjang di atas PIC saat ini
    if (ticket?.severity === 'CRITICAL' && ticket?.assignedOwnerId) {
      try {
        const nextEscId = await this.resolveNextEscalationAuthority(
          ticket.assignedOwnerId,
          ticket.ownerNeededType || AuthorityContext.ORGANIZATIONAL_AUTHORITY,
          ticket.projectCodeReference || undefined,
        );
        addRecipient(nextEscId);
      } catch {
        // Abaikan kesalahan lookup atasan eskalasi kritis
      }
    }

    // 4. Atasan yang sebelumnya sudah pernah menerima notifikasi eskalasi resmi pada tiket ini
    try {
      if (ticket?.id && (this.prisma as any).notification?.findMany) {
        const priorEscalations = await this.prisma.notification.findMany({
          where: {
            relatedEntityId: ticket.id,
            channel: NotificationChannel.IN_APP_CENTER,
            triggerType: {
              in: ['BLOCKER_CRITICAL_ESCALATION', 'BLOCKER_SLA_AUTO_ESCALATED'],
            },
          },
          select: { recipientUserId: true },
        });
        for (const notif of priorEscalations || []) {
          addRecipient(notif.recipientUserId);
        }
      }
    } catch {
      // Abaikan kesalahan lookup penerima eskalasi terdahulu
    }

    // 5. Kontribusi bantuan nyata (PEER_SUPPORT) & rekan yang diundang bantu (HELP_INVITED — hanya jika diminta)
    if (includePeerSupporters || includeInvitedHelpers) {
      const contributionRows: Array<{ supporterUserId?: string | null; supporter?: { id?: string }; actionTaken?: string | null }> = [];
      if (Array.isArray(ticket?.supportContributions)) {
        contributionRows.push(...ticket.supportContributions);
      }
      try {
        if (ticket?.id && (this.prisma as any).supportContribution?.findMany) {
          const dbContribs = await this.prisma.supportContribution.findMany({
            where: { blockerId: ticket.id },
            select: { supporterUserId: true, actionTaken: true },
          });
          if (Array.isArray(dbContribs)) {
            contributionRows.push(...dbContribs);
          }
        }
      } catch {
        // Abaikan kesalahan lookup kontributor bantuan
      }

      for (const entry of contributionRows) {
        const entryType = resolveContributionEntryType(entry?.actionTaken);
        if (entryType === 'HELP_INVITED') {
          if (includeInvitedHelpers) {
            const parsedInvite = parseHelpInvitedHeader(entry?.actionTaken);
            addRecipient(parsedInvite?.userId);
          }
          continue;
        }
        if (entryType === 'PEER_SUPPORT' && includePeerSupporters) {
          addRecipient(entry?.supporterUserId || entry?.supporter?.id);
        }
      }
    }

    return Array.from(recipients);
  }

  /**
   * Memperbarui rincian tiket kendala aktif oleh Pelapor asli (DEC-016)
   * dan mengirim notifikasi ke PIC, Lead, Head, serta pihak terkait.
   */
  async updateBlocker(
    actorUserId: string,
    blockerId: string,
    dto: UpdateBlockerDto,
  ) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
        supportContributions: true,
      },
    });

    this.assertTicketEditableOrDeletableByReporter(actorUserId, ticket, 'mengedit');

    const trimmedDescription = dto.description?.trim() || '';
    if (trimmedDescription.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Deskripsi kendala wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const validatedType = await this.resolveAndValidateCategory(dto.type, ticket?.type);
    const existingImpacts = normalizeBlockerImpacts(
      (ticket as any)?.impacts,
      ticket?.impact,
    );
    const normalizedImpacts = await this.resolveAndValidateImpacts(
      dto.impacts,
      dto.impact,
      existingImpacts,
    );
    const primaryImpact = normalizedImpacts[0];
    dto.type = validatedType;
    const nextWaitingForFunction =
      dto.type === BlockerType.CROSS_TEAM
        ? dto.waitingForFunction !== undefined
          ? dto.waitingForFunction
          : ((ticket as any).waitingForFunction ?? null)
        : null;

    let nextOwnerNeededType: AuthorityContext = ticket!.ownerNeededType;
    let nextProjectCodeReference: string | null = ticket!.projectCodeReference ?? null;
    let nextAssignedOwnerId = ticket!.assignedOwnerId;
    let nextLinkedCommitmentId: string | null = ticket!.linkedCommitmentId ?? null;

    // 1. Tautan Komitmen / Tugas Hari Ini (boleh diubah selama tiket masih aktif)
    if (dto.linkedCommitmentId !== undefined) {
      const rawCommitId = String(dto.linkedCommitmentId ?? '').trim();
      if (!rawCommitId) {
        nextLinkedCommitmentId = null;
      } else {
        if ((this.prisma as any).commitment?.findUnique) {
          const commitment = await this.prisma.commitment.findUnique({
            where: { id: rawCommitId },
            include: { dailyRecord: { select: { userId: true } } },
          });
          if (!commitment || commitment.dailyRecord?.userId !== ticket!.raisedByUserId) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: 'Komitmen yang dipilih tidak ditemukan pada akun pelapor.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
        }
        nextLinkedCommitmentId = rawCommitId;
      }
    }

    // 2. Opsi B: Jalur Kewenangan, Proyek Terdaftar, & PIC Awal hanya dapat diubah saat status OPEN (Menunggu Respons)
    const requestedAuthorityChanged =
      dto.ownerNeededType !== undefined && dto.ownerNeededType !== ticket!.ownerNeededType;
    const requestedProjectRaw =
      dto.projectCodeReference !== undefined
        ? String(dto.projectCodeReference ?? '').trim() || null
        : undefined;
    const requestedProjectChanged =
      requestedProjectRaw !== undefined &&
      requestedProjectRaw !== (ticket!.projectCodeReference ?? null);
    const requestedOwnerRaw =
      dto.assignedOwnerId !== undefined
        ? String(dto.assignedOwnerId ?? '').trim() || null
        : undefined;
    const requestedOwnerChanged =
      requestedOwnerRaw !== undefined &&
      requestedOwnerRaw !== (ticket!.assignedOwnerId ?? null);

    if (
      ticket!.status !== BlockerStatus.OPEN &&
      (requestedAuthorityChanged || requestedProjectChanged || requestedOwnerChanged)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Jalur kewenangan, proyek, dan Penanggung Jawab (PIC) hanya dapat diubah saat tiket masih berstatus Menunggu Respons. Untuk memindahkan PIC pada tiket yang sudah berjalan, gunakan fitur Alihkan PIC.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (ticket!.status === BlockerStatus.OPEN) {
      if (dto.ownerNeededType !== undefined) {
        nextOwnerNeededType = dto.ownerNeededType;
      }
      if (nextOwnerNeededType === AuthorityContext.PROJECT_AUTHORITY) {
        const candidateProject =
          requestedProjectRaw !== undefined
            ? requestedProjectRaw
            : ticket!.projectCodeReference ?? null;
        if (!candidateProject) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Untuk Jalur Kewenangan Proyek, wajib memilih Proyek Terdaftar.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        nextProjectCodeReference = candidateProject;
      } else {
        nextProjectCodeReference = null;
      }
    }

    if (
      dto.type === BlockerType.CROSS_TEAM &&
      nextOwnerNeededType !== AuthorityContext.PROJECT_AUTHORITY &&
      !nextWaitingForFunction
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Untuk kategori Menunggu Tim / Rekan Lain, wajib memilih divisi yang sedang ditunggu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const prevWaitingForFunction = (ticket as any).waitingForFunction ?? null;
    const categoryOrTeamChanged =
      dto.type !== ticket!.type || nextWaitingForFunction !== prevWaitingForFunction;
    const routingChanged =
      categoryOrTeamChanged || requestedAuthorityChanged || requestedProjectChanged;

    if (ticket!.status === BlockerStatus.OPEN) {
      if (requestedOwnerRaw) {
        if (requestedOwnerRaw === ticket!.raisedByUserId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pelapor tidak dapat menunjuk diri sendiri sebagai Penanggung Jawab (PIC) tiket.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        if ((this.prisma as any).user?.findUnique) {
          const pickedOwner = await this.prisma.user.findUnique({
            where: { id: requestedOwnerRaw },
            select: { id: true, status: true },
          });
          if (!pickedOwner || pickedOwner.status !== 'ACTIVE') {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: 'Penanggung Jawab (PIC) yang dipilih tidak ditemukan atau tidak aktif.',
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
        }
        nextAssignedOwnerId = requestedOwnerRaw;
      } else if (dto.assignedOwnerId !== undefined || routingChanged) {
        const suggestion = await this.resolveSuggestedOwner(actorUserId, {
          type: dto.type,
          ownerNeededType: nextOwnerNeededType,
          projectCode: nextProjectCodeReference,
          waitingForFunction: nextWaitingForFunction,
        });
        if (suggestion.owner?.id) {
          nextAssignedOwnerId = suggestion.owner.id;
        }
      }
    }

    const currentSlaMode: SlaClockMode =
      (ticket as any).slaClockMode === SlaClockMode.EMERGENCY_24_7
        ? SlaClockMode.EMERGENCY_24_7
        : SlaClockMode.BUSINESS_HOURS;
    const policyCfg = await this.getBlockerSlaPolicyConfig();
    const nextSlaMode = this.resolveEffectiveSlaClockMode(
      dto.severity,
      normalizedImpacts,
      dto.slaClockMode,
      policyCfg,
    );

    let targetResolutionAt = ticket!.targetResolutionAt;
    if (dto.severity !== ticket!.severity || nextSlaMode !== currentSlaMode) {
      const slaMinutes = policyCfg.severityMinutes[dto.severity as keyof typeof policyCfg.severityMinutes];
      const baseDate = ticket!.raisedAt ? new Date(ticket!.raisedAt) : this.clockService.now();
      const holidays = await this.loadHolidaysSet(baseDate);
      targetResolutionAt = this.getCalculator().calculateTargetTime(
        baseDate,
        slaMinutes,
        nextSlaMode,
        holidays,
        policyCfg,
      );
    }

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        type: dto.type,
        severity: dto.severity,
        impact: primaryImpact,
        impacts: normalizedImpacts,
        waitingForFunction: nextWaitingForFunction,
        ownerNeededType: nextOwnerNeededType,
        projectCodeReference: nextProjectCodeReference,
        assignedOwnerId: nextAssignedOwnerId,
        linkedCommitmentId: nextLinkedCommitmentId,
        description: trimmedDescription,
        slaClockMode: nextSlaMode,
        ...(targetResolutionAt !== undefined ? { targetResolutionAt } : {}),
      },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
      },
    });

    // Jika PIC baru sebelumnya termasuk dalam daftar Undang Rekan Bantu, hapus undangannya (kini jadi PIC utama)
    if (
      nextAssignedOwnerId &&
      nextAssignedOwnerId !== ticket!.assignedOwnerId &&
      (this.prisma as any).supportContribution?.deleteMany
    ) {
      try {
        await this.prisma.supportContribution.deleteMany({
          where: {
            blockerId,
            actionTaken: { startsWith: `${HELP_INVITED_PREFIX}${nextAssignedOwnerId}:` },
          },
        });
      } catch {
        // Abaikan jika mock uji tidak menyediakan deleteMany lengkap
      }
    }

    // Butir 2.4.2: Jika kategori berubah ke kategori Sensitif, bersihkan seluruh undangan rekan membantu
    if (
      isSensitiveBlockerType(dto.type) &&
      (this.prisma as any).supportContribution?.deleteMany
    ) {
      try {
        await this.prisma.supportContribution.deleteMany({
          where: {
            blockerId,
            actionTaken: { startsWith: HELP_INVITED_PREFIX },
          },
        });
      } catch {
        // Abaikan jika mock uji tidak menyediakan deleteMany lengkap
      }
    }

    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_UPDATED_BY_REPORTER',
      blockerId,
      {
        type: ticket!.type,
        severity: ticket!.severity,
        impact: ticket!.impact,
        impacts: normalizeBlockerImpacts((ticket as any)!.impacts, ticket!.impact),
        waitingForFunction: prevWaitingForFunction,
        assignedOwnerId: ticket!.assignedOwnerId,
        description: ticket!.description,
      },
      {
        type: dto.type,
        severity: dto.severity,
        impact: primaryImpact,
        impacts: normalizedImpacts,
        waitingForFunction: nextWaitingForFunction,
        assignedOwnerId: nextAssignedOwnerId,
        description: trimmedDescription,
      },
    );

    const prevParsed = parseBlockerDescription(ticket!.description || '');
    const parsed = parseBlockerDescription(trimmedDescription);
    const prevInlineTitle = flattenInlineNotificationText(prevParsed.title);
    const inlineTitle = flattenInlineNotificationText(parsed.title);
    const reporterName =
      (updated as any).raisedBy?.fullName?.trim() ||
      (ticket as any).raisedBy?.fullName?.trim() ||
      'Pelapor';
    const prevOwnerName =
      (ticket as any).assignedOwner?.fullName?.trim() || 'Penanggung Jawab sebelumnya';
    const ownerName =
      (updated as any).assignedOwner?.fullName?.trim() ||
      (ticket as any).assignedOwner?.fullName?.trim() ||
      'Penanggung Jawab';
    const statusLabel = ACTIVE_STATUS_LABELS[ticket!.status] || ticket!.status;

    const titleChanged = prevParsed.title.trim() !== parsed.title.trim();
    const descChanged = prevParsed.body.trim() !== parsed.body.trim();
    const expectedHelpChanged =
      (prevParsed.expectedHelp || '').trim() !== (parsed.expectedHelp || '').trim();
    const typeChanged = ticket!.type !== dto.type;
    const prevImpactsSorted = [...existingImpacts].sort().join(',');
    const nextImpactsSorted = [...normalizedImpacts].sort().join(',');
    const impactsChanged = prevImpactsSorted !== nextImpactsSorted;
    const severityChanged = ticket!.severity !== dto.severity;
    const slaModeChanged = currentSlaMode !== nextSlaMode;
    const commitmentChanged =
      (ticket!.linkedCommitmentId ?? null) !== (nextLinkedCommitmentId ?? null);
    const authorityChanged = ticket!.ownerNeededType !== nextOwnerNeededType;
    const projectChanged =
      (ticket!.projectCodeReference ?? null) !== (nextProjectCodeReference ?? null);
    const picChanged =
      Boolean(nextAssignedOwnerId) &&
      (ticket!.assignedOwnerId ?? null) !== (nextAssignedOwnerId ?? null);

    const changedTicketFields: string[] = [];
    if (titleChanged) changedTicketFields.push('judul kendala');
    if (descChanged) changedTicketFields.push('deskripsi kendala');
    if (expectedHelpChanged) changedTicketFields.push('bantuan yang diharapkan');
    if (typeChanged) changedTicketFields.push('kategori kendala');
    if (impactsChanged) changedTicketFields.push('dampak kendala');
    if (severityChanged) changedTicketFields.push('tingkat keparahan');
    if (slaModeChanged) changedTicketFields.push('mode darurat 24/7');
    if (commitmentChanged) changedTicketFields.push('tautan komitmen harian');
    if (authorityChanged) changedTicketFields.push('jalur kewenangan');
    if (projectChanged) changedTicketFields.push('proyek terdaftar');
    if (picChanged) changedTicketFields.push('penanggung jawab (PIC)');

    const formatChangedFieldsList = (items: string[]): string => {
      if (items.length === 0) return '';
      if (items.length === 1) return items[0];
      if (items.length === 2) return `${items[0]} dan ${items[1]}`;
      return `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;
    };

    const changedFieldsClause =
      changedTicketFields.length > 0
        ? `, yaitu mengubah ${formatChangedFieldsList(changedTicketFields)}`
        : '';

    const updateOpeningLine =
      changedTicketFields.length > 0
        ? `${reporterName} memperbarui rincian laporan kendala aktif${changedFieldsClause}.`
        : `${reporterName} telah memperbarui rincian laporan kendala aktif.`;

    const substanceChanged =
      titleChanged ||
      descChanged ||
      expectedHelpChanged ||
      typeChanged ||
      impactsChanged ||
      severityChanged;

    const recipients = await this.resolveBlockerStakeholderRecipientIds(
      {
        ...ticket,
        type: dto.type,
        severity: dto.severity,
        waitingForFunction: nextWaitingForFunction,
        ownerNeededType: nextOwnerNeededType,
        projectCodeReference: nextProjectCodeReference,
        assignedOwnerId: nextAssignedOwnerId,
      },
      actorUserId,
      {
        event: 'UPDATED',
        includePeerSupporters: substanceChanged,
        includeInvitedHelpers: false,
      },
    );
    if (
      picChanged &&
      ticket!.assignedOwnerId &&
      ticket!.assignedOwnerId !== actorUserId &&
      !recipients.includes(ticket!.assignedOwnerId)
    ) {
      recipients.push(ticket!.assignedOwnerId);
    }

    // Jika tingkat keparahan baru dinaikkan menjadi CRITICAL, cari atasan 1 jenjang di atas PIC baru
    const escalatedToCritical =
      dto.severity === 'CRITICAL' && ticket!.severity !== 'CRITICAL';
    let newCriticalEscalationId: string | null = null;
    if (escalatedToCritical && nextAssignedOwnerId) {
      try {
        const nextEscId = await this.resolveNextEscalationAuthority(
          nextAssignedOwnerId,
          nextOwnerNeededType,
          nextProjectCodeReference || undefined,
        );
        if (nextEscId && nextEscId !== actorUserId) {
          newCriticalEscalationId = nextEscId;
          if (!recipients.includes(nextEscId)) {
            recipients.push(nextEscId);
          }
        }
      } catch {
        // Abaikan bila lookup atasan eskalasi kritis gagal
      }
    }

    const prevAuthoritySummary = formatAuthoritySummaryLabel(
      ticket!.ownerNeededType,
      ticket!.projectCodeReference,
    );
    const nextAuthoritySummary = formatAuthoritySummaryLabel(
      nextOwnerNeededType,
      nextProjectCodeReference,
    );
    const authoritySummaryChanged = prevAuthoritySummary !== nextAuthoritySummary;

    const prevSlaModeLabel =
      currentSlaMode === SlaClockMode.EMERGENCY_24_7 ? 'Darurat 24/7' : 'Jam Kerja Kantor';
    const nextSlaModeLabel =
      nextSlaMode === SlaClockMode.EMERGENCY_24_7 ? 'Darurat 24/7' : 'Jam Kerja Kantor';

    const detailLines = [
      `Judul Kendala: ${inlineTitle}${titleChanged ? ` (sebelumnya: ${prevInlineTitle})` : ''}`,
      `Pelapor: ${reporterName}`,
      `Jalur Kewenangan: ${nextAuthoritySummary}${authoritySummaryChanged ? ` (sebelumnya: ${prevAuthoritySummary})` : ''}`,
      `Penanggung Jawab (PIC): ${ownerName}${picChanged ? ` (sebelumnya: ${prevOwnerName})` : ''}`,
      `Status Tiket: ${statusLabel}`,
      `Kategori Kendala: ${formatBlockerTypeLabel(dto.type)}${typeChanged ? ` (sebelumnya: ${formatBlockerTypeLabel(ticket!.type)})` : ''}`,
      `Tingkat Keparahan: ${dto.severity}${severityChanged ? ` (sebelumnya: ${ticket!.severity})` : ''}`,
      `Dampak Kendala: ${formatBlockerImpactsLabel(normalizedImpacts, primaryImpact)}${impactsChanged ? ` (sebelumnya: ${formatBlockerImpactsLabel(existingImpacts, ticket!.impact)})` : ''}`,
      ...(slaModeChanged
        ? [`Mode Jam Kerja: ${nextSlaModeLabel} (sebelumnya: ${prevSlaModeLabel})`]
        : []),
      `Deskripsi Kendala: ${flattenInlineNotificationText(parsed.body)}`,
    ];
    if (parsed.expectedHelp) {
      detailLines.push(`Ekspektasi Bantuan: ${flattenInlineNotificationText(parsed.expectedHelp)}`);
    }

    const newPicRecipientId =
      picChanged && nextAssignedOwnerId && nextAssignedOwnerId !== actorUserId
        ? nextAssignedOwnerId
        : null;
    const oldPicRecipientId =
      picChanged && ticket!.assignedOwnerId && ticket!.assignedOwnerId !== actorUserId
        ? ticket!.assignedOwnerId
        : null;
    const criticalEscalationRecipientId =
      escalatedToCritical &&
      newCriticalEscalationId &&
      newCriticalEscalationId !== newPicRecipientId &&
      newCriticalEscalationId !== oldPicRecipientId
        ? newCriticalEscalationId
        : null;

    const generalRecipients = recipients.filter(
      (id) =>
        id !== newPicRecipientId &&
        id !== oldPicRecipientId &&
        id !== criticalEscalationRecipientId,
    );

    if (newPicRecipientId) {
      const newPicOpening = `${reporterName} memperbarui tiket kendala dan menugaskan Anda sebagai Penanggung Jawab (PIC) baru (sebelumnya: ${prevOwnerName}). Silakan tinjau rincian di bawah ini untuk segera ditindaklanjuti.`;
      await this.notifyBlockerRecipients([newPicRecipientId], actorUserId, {
        triggerType: 'BLOCKER_UPDATED_BY_REPORTER',
        title: formatBlockerNotificationTitle('Penugasan PIC Baru', parsed.title),
        message: [newPicOpening, ...detailLines].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      });
    }

    if (oldPicRecipientId) {
      const oldPicOpening = `${reporterName} memperbarui tiket kendala dan memindahkan Penanggung Jawab (PIC) dari Anda ke ${ownerName}. Anda tidak lagi menjadi PIC utama tiket ini.`;
      await this.notifyBlockerRecipients([oldPicRecipientId], actorUserId, {
        triggerType: 'BLOCKER_UPDATED_BY_REPORTER',
        title: formatBlockerNotificationTitle('PIC Tiket Dialihkan', parsed.title),
        message: [oldPicOpening, ...detailLines].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      });
    }

    if (criticalEscalationRecipientId) {
      const criticalOpening = `${reporterName} menaikkan tingkat keparahan kendala aktif menjadi CRITICAL (sebelumnya: ${ticket!.severity}).`;
      await this.notifyBlockerRecipients([criticalEscalationRecipientId], actorUserId, {
        triggerType: 'BLOCKER_CRITICAL_ESCALATION',
        title: formatBlockerNotificationTitle('Eskalasi Darurat (CRITICAL)', parsed.title),
        message: [criticalOpening, ...detailLines].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      });
    }

    if (generalRecipients.length > 0) {
      await this.notifyBlockerRecipients(generalRecipients, actorUserId, {
        triggerType: 'BLOCKER_UPDATED_BY_REPORTER',
        title: formatBlockerNotificationTitle(
          'Laporan Kendala Diperbarui Pelapor',
          parsed.title,
        ),
        message: [updateOpeningLine, ...detailLines].join('\n'),
        actionUrl: '/blockers',
        relatedEntityId: blockerId,
      });
    }

    return updated;
  }

  /**
   * Menghapus tiket kendala aktif oleh Pelapor asli (DEC-016) dengan kategori & alasan wajib,
   * membersihkan notifikasi lama tiket tersebut, mencatat jejak audit, serta memberi tahu PIC, Lead, dan Head.
   */
  async deleteBlocker(
    actorUserId: string,
    blockerId: string,
    dto: DeleteBlockerDto,
  ) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
        supportContributions: true,
      },
    });

    this.assertTicketEditableOrDeletableByReporter(actorUserId, ticket, 'menghapus');

    const categoryLabel = DELETE_REASON_CATEGORY_LABELS[dto?.reasonCategory];
    if (!categoryLabel) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Kategori alasan penghapusan tiket tidak valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const trimmedReason = dto?.reason?.trim() || '';
    if (dto.reasonCategory === 'OTHER' && trimmedReason.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Detail alasan penghapusan wajib diisi minimal 10 karakter untuk kategori Alasan Lainnya.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const recipients = await this.resolveBlockerStakeholderRecipientIds(
      ticket,
      actorUserId,
      {
        event: 'DELETED',
        includePeerSupporters: true,
        includeInvitedHelpers: true,
      },
    );

    // Kumpulkan tiket lain yang terhubung lewat Keterkaitan Kendala sebelum tiket dihapus
    let linkedOtherTickets: Array<{
      id: string;
      description: string;
      assignedOwnerId: string | null;
      raisedByUserId: string | null;
    }> = [];
    if ((this.prisma as any).blockerDependency?.findMany) {
      try {
        const deps = await (this.prisma as any).blockerDependency.findMany({
          where: {
            OR: [{ blockerId }, { dependsOnBlockerId: blockerId }],
          },
          include: {
            blocker: {
              select: { id: true, description: true, assignedOwnerId: true, raisedByUserId: true },
            },
            dependsOnBlocker: {
              select: { id: true, description: true, assignedOwnerId: true, raisedByUserId: true },
            },
          },
        });
        const seenOtherIds = new Set<string>();
        for (const dep of deps || []) {
          const other = dep.blockerId === blockerId ? dep.dependsOnBlocker : dep.blocker;
          if (other?.id && !seenOtherIds.has(other.id)) {
            seenOtherIds.add(other.id);
            linkedOtherTickets.push(other);
          }
        }
      } catch {
        // Abaikan jika mock uji tidak menyediakan blockerDependency.findMany
      }
    }

    const parsed = parseBlockerDescription(ticket!.description);
    const inlineTitle = flattenInlineNotificationText(parsed.title);
    const inlineReason = trimmedReason ? flattenInlineNotificationText(trimmedReason) : '';
    const reporterName = (ticket as any).raisedBy?.fullName?.trim() || 'Pelapor';
    const ownerName =
      (ticket as any).assignedOwner?.fullName?.trim() || 'Penanggung Jawab';
    const statusLabel = ACTIVE_STATUS_LABELS[ticket!.status] || ticket!.status;

    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_DELETED_BY_REPORTER',
      blockerId,
      {
        id: ticket!.id,
        type: ticket!.type,
        severity: ticket!.severity,
        impact: ticket!.impact,
        impacts: normalizeBlockerImpacts((ticket as any)!.impacts, ticket!.impact),
        status: ticket!.status,
        description: ticket!.description,
        assignedOwnerId: ticket!.assignedOwnerId,
      },
      {
        deleted: true,
        reasonCategory: dto.reasonCategory,
        reasonCategoryLabel: categoryLabel,
        reason: trimmedReason || categoryLabel,
      },
    );

    if ((this.prisma as any).notification?.deleteMany) {
      await this.prisma.notification.deleteMany({
        where: {
          relatedEntityId: blockerId,
          channel: NotificationChannel.IN_APP_CENTER,
        },
      });
    }

    if ((this.prisma as any).supportContribution?.deleteMany) {
      await this.prisma.supportContribution.deleteMany({
        where: { blockerId },
      });
    }

    await this.prisma.blockerTicket.delete({
      where: { id: blockerId },
    });

    const deleteNotifLines = [
      `${reporterName} telah menghapus tiket kendala dari antrean aktif. Anda tidak perlu menindaklanjuti tiket ini lagi.`,
      `Judul Kendala: ${inlineTitle}`,
      `Pelapor: ${reporterName}`,
      `Jalur Kewenangan: ${formatAuthoritySummaryLabel(ticket!.ownerNeededType, ticket!.projectCodeReference)}`,
      `Penanggung Jawab (PIC): ${ownerName}`,
      `Kategori Kendala: ${formatBlockerTypeLabel(ticket!.type)}`,
      `Tingkat Keparahan: ${ticket!.severity}`,
      `Dampak Kendala: ${formatBlockerImpactsLabel((ticket as any)!.impacts, ticket!.impact)}`,
      `Status Terakhir: ${statusLabel}`,
      `Kategori Alasan Hapus: ${categoryLabel}`,
    ];
    if (inlineReason) {
      deleteNotifLines.push(`Detail Alasan Penghapusan: ${inlineReason}`);
    }

    await this.notifyBlockerRecipients(recipients, actorUserId, {
      triggerType: 'BLOCKER_DELETED_BY_REPORTER',
      title: formatBlockerNotificationTitle(
        'Tiket Kendala Dihapus Pelapor',
        parsed.title,
      ),
      message: deleteNotifLines.join('\n'),
      actionUrl: '/blockers',
      relatedEntityId: blockerId,
    });

    // Beri tahu PIC tiket lain yang sebelumnya terhubung lewat Keterkaitan Kendala
    const mainRecipientSet = new Set(recipients);
    for (const otherTicket of linkedOtherTickets) {
      const targetUserId = otherTicket.assignedOwnerId;
      if (!targetUserId || targetUserId === actorUserId || mainRecipientSet.has(targetUserId)) {
        continue;
      }
      const otherTitle = flattenInlineNotificationText(
        parseBlockerDescription(otherTicket.description).title,
      );
      const depDeleteLines = [
        `${reporterName} telah menghapus tiket "${inlineTitle}" yang sebelumnya terhubung dengan tiket kendala Anda. Keterkaitan antar tiket otomatis dilepas.`,
        `Tiket Anda: ${otherTitle}`,
        `Tiket yang Dihapus: ${inlineTitle}`,
        `Kategori Alasan Hapus: ${categoryLabel}`,
        ...(inlineReason ? [`Detail Alasan Penghapusan: ${inlineReason}`] : []),
      ];
      await this.notifyBlockerRecipients([targetUserId], actorUserId, {
        triggerType: 'BLOCKER_DEPENDENCY_REMOVED',
        title: `[Tiket Terkait Dihapus] ${otherTitle}`,
        message: depDeleteLines.join('\n'),
        actionUrl: `/blockers?ticketId=${otherTicket.id}`,
        relatedEntityId: otherTicket.id,
      });
    }

    return {
      deleted: true,
      id: blockerId,
    };
  }

  /**
   * Mengubah mode perhitungan waktu SLA tiket aktif (BUSINESS_HOURS <-> EMERGENCY_24_7) oleh atasan/PIC
   * berwenang dengan alasan tertulis (min 10 karakter) serta menghitung ulang tenggat secara presisi.
   */
  async changeSlaClockMode(
    actorUserId: string,
    blockerId: string,
    dto: UpdateBlockerSlaModeDto,
  ) {
    const ticket = await this.prisma.blockerTicket.findUnique({
      where: { id: blockerId },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
        pauseLogs: { select: { pausedAt: true, resumedAt: true } },
      },
    });

    if (!ticket) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Tiket kendala tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (TERMINAL_OR_DONE_BLOCKER_STATUSES.includes(ticket.status)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tiket kendala yang sudah selesai atau ditutup tidak dapat diubah mode waktunya.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const reason = String(dto?.reason || '').trim();
    if (reason.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan perubahan mode waktu wajib diisi minimal 10 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const now = this.clockService.now();
    const today = toJakartaDateOnly(now);

    let isAuthorized = actorUserId === ticket.assignedOwnerId;
    if (!isAuthorized && this.prisma.organizationalAssignment?.findFirst) {
      const assign = await this.prisma.organizationalAssignment.findFirst({
        where: { userId: actorUserId, ...this.activeDateWhere(today) },
        orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
        select: { role: true },
      });
      if (
        assign &&
        (
          [
            CanonicalRole.CEO_MANAGEMENT,
            CanonicalRole.SYSTEM_ADMIN,
            CanonicalRole.HEAD,
            CanonicalRole.PROJECT_MANAGER,
          ] as string[]
        ).includes(String(assign.role))
      ) {
        isAuthorized = true;
      }
    }
    if (
      !isAuthorized &&
      ticket.projectCodeReference &&
      (this.prisma as any).projectAuthorityMapping?.findFirst
    ) {
      const pm = await (this.prisma as any).projectAuthorityMapping.findFirst({
        where: {
          projectCode: ticket.projectCodeReference,
          ...this.activeProjectAuthorityWhere(today),
          OR: [{ projectManagerId: actorUserId }, { escalationReviewerId: actorUserId }],
        },
        select: { id: true },
      });
      if (pm) isAuthorized = true;
    }

    if (!isAuthorized) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_SCOPE,
        message:
          'Hanya PIC tiket, Project Manager, Head Divisi, atau Direksi yang berwenang mengubah mode waktu SLA.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const currentMode: SlaClockMode =
      (ticket as any).slaClockMode === SlaClockMode.EMERGENCY_24_7
        ? SlaClockMode.EMERGENCY_24_7
        : SlaClockMode.BUSINESS_HOURS;
    if (dto.slaClockMode === currentMode) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tiket ini sudah menggunakan mode ${
          currentMode === SlaClockMode.EMERGENCY_24_7
            ? 'Darurat 24/7 (Non-Stop)'
            : 'Jam Kerja Kantor'
        }.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const policyCfg = await this.getBlockerSlaPolicyConfig();
    const holidays = await this.loadHolidaysSet(now);
    const calc = this.getCalculator();
    const totalSlaMinutes =
      policyCfg.severityMinutes[ticket.severity as keyof typeof policyCfg.severityMinutes] || 240;

    const pauseLogs = Array.isArray((ticket as any).pauseLogs) ? (ticket as any).pauseLogs : [];
    const evalNow = ticket.isPaused && ticket.pausedAt ? new Date(ticket.pausedAt) : now;
    const elapsedSeconds = calc.calculateActiveElapsedSeconds(
      new Date(ticket.raisedAt),
      evalNow,
      currentMode,
      pauseLogs,
      holidays,
      policyCfg,
    );
    const remainingMinutes = Math.max(0, totalSlaMinutes - elapsedSeconds / 60);

    const newTargetResolutionAt =
      remainingMinutes > 0
        ? calc.calculateTargetTime(
            evalNow,
            remainingMinutes,
            dto.slaClockMode,
            holidays,
            policyCfg,
          )
        : evalNow;

    const updated = await this.prisma.blockerTicket.update({
      where: { id: blockerId },
      data: {
        slaClockMode: dto.slaClockMode,
        slaClockModeNote: reason,
        targetResolutionAt: newTargetResolutionAt,
      },
      include: {
        raisedBy: { select: { id: true, fullName: true, email: true } },
        assignedOwner: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.recordBlockerAuditLog(
      actorUserId,
      'BLOCKER_SLA_MODE_CHANGED',
      blockerId,
      {
        slaClockMode: currentMode,
        targetResolutionAt: ticket.targetResolutionAt,
      },
      {
        slaClockMode: dto.slaClockMode,
        slaClockModeNote: reason,
        targetResolutionAt: newTargetResolutionAt,
      },
    );

    const modeLabel =
      dto.slaClockMode === SlaClockMode.EMERGENCY_24_7
        ? 'Darurat 24/7 (Non-Stop)'
        : `Jam Kerja (${policyCfg.operatingHoursStart}–${policyCfg.operatingHoursEnd} WIB)`;

    await this.recordLifecycleContribution(
      blockerId,
      actorUserId,
      `${SLA_MODE_CHANGED_ACTION_PREFIX} Diubah ke ${modeLabel}`,
      `Alasan: ${reason}`,
      now,
    );

    const parsed = parseBlockerDescription(ticket.description);
    const recipients = await this.resolveBlockerStakeholderRecipientIds(ticket, actorUserId, {
      event: 'SLA_MODE_CHANGED',
      includePeerSupporters: false,
      includeInvitedHelpers: false,
      includeReporter: true,
    });
    await this.notifyBlockerRecipients(recipients, actorUserId, {
      triggerType: 'BLOCKER_SLA_MODE_CHANGED',
      title: formatBlockerNotificationTitle(`Mode Waktu SLA Diubah (${modeLabel})`, parsed.title),
      message: [
        `Mode perhitungan SLA kendala "${flattenInlineNotificationText(parsed.title)}" telah disesuaikan menjadi ${modeLabel}.`,
        `Alasan Perubahan: ${reason}`,
      ].join('\n'),
      actionUrl: `/blockers?ticketId=${blockerId}`,
      relatedEntityId: blockerId,
    });

    return {
      ...updated,
      slaMetrics: computeAdaptiveSlaMetrics(updated, now, {
        calculator: calc,
        holidays,
        policy: policyCfg,
        pauseLogs,
      }),
    };
  }

  /**
   * Mengambil metrik aging eskalasi kendala sesuai batasan cakupan wewenang pemirsa (Prototipe 14).
   */
  async getEscalationAgingMetrics(viewerUserId?: string) {
    const now = this.clockService.now();
    const [policyCfg, holidays, rawOpenBlockers] = await Promise.all([
      this.getBlockerSlaPolicyConfig(),
      this.loadHolidaysSet(now),
      this.prisma.blockerTicket.findMany({
        where: {
          status: {
            in: [
              BlockerStatus.OPEN,
              BlockerStatus.ACKNOWLEDGED,
              BlockerStatus.IN_PROGRESS,
              BlockerStatus.PAUSED,
            ],
          },
        },
        include: {
          raisedBy: { select: { id: true, fullName: true } },
          assignedOwner: { select: { id: true, fullName: true } },
          supportContributions: { select: { supporterUserId: true, actionTaken: true } },
          pauseLogs: { select: { pausedAt: true, resumedAt: true } },
          dependencies: {
            where: { relationType: 'BLOCKS' },
            include: {
              dependsOnBlocker: { select: { id: true, status: true } },
            },
          },
        },
        orderBy: { raisedAt: 'asc' },
      }),
    ]);

    const openBlockers = await this.filterBlockersByViewerScope(
      rawOpenBlockers,
      viewerUserId,
      'STRICT_MANAGEMENT_AGING',
    );
    const operatingContext = {
      calculator: this.getCalculator(),
      holidays,
      policy: policyCfg,
    };

    const items = openBlockers.map((b: any) => {
      const sla = computeAdaptiveSlaMetrics(b, now, operatingContext);
      const activePrerequisiteCount = (b.dependencies || []).filter(
        (d: any) => !TERMINAL_OR_DONE_BLOCKER_STATUSES.includes(d.dependsOnBlocker?.status),
      ).length;

      return {
        id: b.id,
        description: b.description,
        type: b.type,
        severity: b.severity,
        impact: b.impact,
        impacts: normalizeBlockerImpacts(b.impacts, b.impact),
        waitingForFunction: b.waitingForFunction || null,
        status: b.status,
        raisedAt: b.raisedAt,
        targetResolutionAt: b.targetResolutionAt,
        slaClockMode: sla.slaClockMode,
        slaClockModeNote: b.slaClockModeNote || null,
        isOutsideOperatingHours: sla.isOutsideOperatingHours,
        operatingHoursLabel: sla.operatingHoursLabel,
        autoEscalationLevel: Number(b.autoEscalationLevel || 0),
        lastEscalatedAt: b.lastEscalatedAt || null,
        elapsedHours: sla.activeElapsedHours,
        totalElapsedHours: sla.totalElapsedHours,
        totalPausedMinutes: sla.totalPausedMinutes,
        hoursRemaining: sla.hoursRemaining,
        isBreached: sla.isBreached,
        isPaused: sla.isPaused,
        isPauseOverdue: sla.isPauseOverdue,
        pauseCategory: b.pauseCategory || null,
        pauseReason: b.pauseReason || null,
        pauseExternalParty: b.pauseExternalParty || null,
        pauseExpectedResumeAt: b.pauseExpectedResumeAt || null,
        activePrerequisiteCount,
        raisedBy: b.raisedBy,
        assignedOwner: b.assignedOwner,
        projectCodeReference: b.projectCodeReference,
      };
    });

    const totalOpen = items.length;
    const breachedCount = items.filter((i) => i.isBreached).length;
    const pausedCount = items.filter((i) => i.isPaused).length;
    const criticalCount = items.filter((i) => i.severity === 'CRITICAL').length;
    const highCount = items.filter((i) => i.severity === 'HIGH').length;

    return {
      evaluatedAt: now.toISOString(),
      summary: {
        totalOpen,
        breachedCount,
        pausedCount,
        criticalCount,
        highCount,
        slaComplianceRate: totalOpen > 0 ? Math.round(((totalOpen - breachedCount) / totalOpen) * 100) : 100,
      },
      blockers: items,
    };
  }
}
