import { Injectable } from '@nestjs/common';
import { BlockerSlaConfig } from '../../policy/policy.constants';

export type SlaClockModeLike = 'BUSINESS_HOURS' | 'EMERGENCY_24_7';

export interface OperatingHoursPolicyConfig {
  operatingHoursStart: string;
  operatingHoursEnd: string;
  startMinutes: number;
  endMinutes: number;
  operatingDays: number[];
  autoEmergencyImpacts: string[];
}

export interface PauseInterval {
  pausedAt: Date | string;
  resumedAt?: Date | string | null;
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_OPERATING_DAYS = [1, 2, 3, 4, 5];

function parseHhmmToMinutes(raw: unknown, fallbackMinutes: number): { label: string; minutes: number } {
  const str = String(raw || '').trim();
  const match = str.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) {
    const h = String(Math.floor(fallbackMinutes / 60)).padStart(2, '0');
    const m = String(fallbackMinutes % 60).padStart(2, '0');
    return { label: `${h}:${m}`, minutes: fallbackMinutes };
  }
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return { label: str, minutes };
}

@Injectable()
export class OperatingHoursCalculator {
  normalizePolicy(cfg?: Partial<BlockerSlaConfig> | null): OperatingHoursPolicyConfig {
    const startParsed = parseHhmmToMinutes(cfg?.operatingHoursStart, 9 * 60);
    const endParsed = parseHhmmToMinutes(cfg?.operatingHoursEnd, 17 * 60);

    const startMinutes = startParsed.minutes < endParsed.minutes ? startParsed.minutes : 9 * 60;
    const endMinutes = startParsed.minutes < endParsed.minutes ? endParsed.minutes : 17 * 60;
    const operatingHoursStart =
      startParsed.minutes < endParsed.minutes ? startParsed.label : '09:00';
    const operatingHoursEnd =
      startParsed.minutes < endParsed.minutes ? endParsed.label : '17:00';

    let operatingDays = DEFAULT_OPERATING_DAYS;
    if (Array.isArray(cfg?.operatingDays) && cfg.operatingDays.length > 0) {
      const valid = Array.from(
        new Set(cfg.operatingDays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
      );
      if (valid.length > 0) {
        operatingDays = valid;
      }
    } else if (cfg?.countWeekends === true) {
      operatingDays = [0, 1, 2, 3, 4, 5, 6];
    }

    const autoEmergencyImpacts =
      Array.isArray(cfg?.autoEmergencyImpacts) && cfg.autoEmergencyImpacts.length > 0
        ? cfg.autoEmergencyImpacts.map((v) => String(v).trim().toUpperCase()).filter(Boolean)
        : ['PRODUCTION'];

    return {
      operatingHoursStart,
      operatingHoursEnd,
      startMinutes,
      endMinutes,
      operatingDays,
      autoEmergencyImpacts,
    };
  }

  private getWibDayInfo(at: Date): {
    ymd: string;
    dow: number;
    minuteOfDay: number;
    dayStartUtcMs: number;
  } {
    const wib = new Date(at.getTime() + WIB_OFFSET_MS);
    const year = wib.getUTCFullYear();
    const month = wib.getUTCMonth();
    const day = wib.getUTCDate();
    const dow = wib.getUTCDay();
    const minuteOfDay = wib.getUTCHours() * 60 + wib.getUTCMinutes();
    const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayStartUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - WIB_OFFSET_MS;
    return { ymd, dow, minuteOfDay, dayStartUtcMs };
  }

  private isWorkingDay(
    ymd: string,
    dow: number,
    holidays: Set<string>,
    policy: OperatingHoursPolicyConfig,
  ): boolean {
    if (holidays.has(ymd)) return false;
    return policy.operatingDays.includes(dow);
  }

  isWithinOperatingHours(
    at: Date,
    holidays: Set<string>,
    policyInput?: Partial<BlockerSlaConfig> | OperatingHoursPolicyConfig | null,
  ): boolean {
    const policy =
      policyInput && 'startMinutes' in policyInput && 'endMinutes' in policyInput
        ? policyInput
        : this.normalizePolicy(policyInput);
    const { ymd, dow, dayStartUtcMs } = this.getWibDayInfo(at);
    if (!this.isWorkingDay(ymd, dow, holidays, policy)) {
      return false;
    }
    const atMs = at.getTime();
    const workStartMs = dayStartUtcMs + policy.startMinutes * 60_000;
    const workEndMs = dayStartUtcMs + policy.endMinutes * 60_000;
    return atMs >= workStartMs && atMs < workEndMs;
  }

  getNextOperatingWindowStart(
    at: Date,
    holidays: Set<string>,
    policyInput?: Partial<BlockerSlaConfig> | OperatingHoursPolicyConfig | null,
  ): Date {
    const policy =
      policyInput && 'startMinutes' in policyInput && 'endMinutes' in policyInput
        ? policyInput
        : this.normalizePolicy(policyInput);

    let cursorMs = at.getTime();
    for (let i = 0; i < 365; i++) {
      const info = this.getWibDayInfo(new Date(cursorMs));
      if (this.isWorkingDay(info.ymd, info.dow, holidays, policy)) {
        const workStartMs = info.dayStartUtcMs + policy.startMinutes * 60_000;
        const workEndMs = info.dayStartUtcMs + policy.endMinutes * 60_000;
        if (cursorMs < workStartMs) {
          return new Date(workStartMs);
        }
        if (cursorMs < workEndMs) {
          return new Date(cursorMs);
        }
      }
      cursorMs = info.dayStartUtcMs + DAY_MS;
    }

    return at;
  }

  calculateTargetTime(
    startAt: Date,
    durationMinutes: number,
    mode: SlaClockModeLike,
    holidays: Set<string>,
    policyInput?: Partial<BlockerSlaConfig> | OperatingHoursPolicyConfig | null,
  ): Date {
    const safeMinutes = Math.max(0, Number(durationMinutes) || 0);
    if (mode === 'EMERGENCY_24_7') {
      return new Date(startAt.getTime() + safeMinutes * 60_000);
    }

    const policy =
      policyInput && 'startMinutes' in policyInput && 'endMinutes' in policyInput
        ? policyInput
        : this.normalizePolicy(policyInput);

    let remainingMs = Math.round(safeMinutes * 60_000);
    let cursorMs = this.getNextOperatingWindowStart(startAt, holidays, policy).getTime();

    if (remainingMs <= 0) {
      return new Date(cursorMs);
    }

    for (let i = 0; i < 365; i++) {
      const info = this.getWibDayInfo(new Date(cursorMs));
      if (this.isWorkingDay(info.ymd, info.dow, holidays, policy)) {
        const workStartMs = info.dayStartUtcMs + policy.startMinutes * 60_000;
        const workEndMs = info.dayStartUtcMs + policy.endMinutes * 60_000;

        if (cursorMs < workStartMs) {
          cursorMs = workStartMs;
        }
        if (cursorMs < workEndMs) {
          const availableMs = workEndMs - cursorMs;
          if (remainingMs <= availableMs) {
            return new Date(cursorMs + remainingMs);
          }
          remainingMs -= availableMs;
        }
      }
      cursorMs = info.dayStartUtcMs + DAY_MS;
    }

    return new Date(startAt.getTime() + safeMinutes * 60_000);
  }

  calculateActiveElapsedSeconds(
    startAt: Date,
    endAt: Date,
    mode: SlaClockModeLike,
    pauseIntervals: PauseInterval[],
    holidays: Set<string>,
    policyInput?: Partial<BlockerSlaConfig> | OperatingHoursPolicyConfig | null,
  ): number {
    const startMs = startAt.getTime();
    const endMs = endAt.getTime();
    if (endMs <= startMs) return 0;

    const policy =
      policyInput && 'startMinutes' in policyInput && 'endMinutes' in policyInput
        ? policyInput
        : this.normalizePolicy(policyInput);

    const workingSegments: Array<{ start: number; end: number }> = [];
    if (mode === 'EMERGENCY_24_7') {
      workingSegments.push({ start: startMs, end: endMs });
    } else {
      let dayCursorMs = this.getWibDayInfo(startAt).dayStartUtcMs;
      const lastDayStartMs = this.getWibDayInfo(endAt).dayStartUtcMs;
      let guard = 0;
      while (dayCursorMs <= lastDayStartMs && guard < 366) {
        guard += 1;
        const info = this.getWibDayInfo(new Date(dayCursorMs));
        if (this.isWorkingDay(info.ymd, info.dow, holidays, policy)) {
          const winStart = Math.max(startMs, info.dayStartUtcMs + policy.startMinutes * 60_000);
          const winEnd = Math.min(endMs, info.dayStartUtcMs + policy.endMinutes * 60_000);
          if (winStart < winEnd) {
            workingSegments.push({ start: winStart, end: winEnd });
          }
        }
        dayCursorMs += DAY_MS;
      }
    }

    if (workingSegments.length === 0) return 0;

    // Gabungkan rentang jeda agar tidak pernah memotong dua kali bila tumpang tindih
    const rawPauses = (pauseIntervals || [])
      .map((p) => {
        const s = Math.max(startMs, new Date(p.pausedAt).getTime());
        const e = Math.min(endMs, p.resumedAt ? new Date(p.resumedAt).getTime() : endMs);
        return { start: s, end: e };
      })
      .filter((p) => Number.isFinite(p.start) && Number.isFinite(p.end) && p.start < p.end)
      .sort((a, b) => a.start - b.start);

    const mergedPauses: Array<{ start: number; end: number }> = [];
    for (const p of rawPauses) {
      const last = mergedPauses[mergedPauses.length - 1];
      if (!last || p.start > last.end) {
        mergedPauses.push({ ...p });
      } else {
        last.end = Math.max(last.end, p.end);
      }
    }

    let activeMs = 0;
    for (const seg of workingSegments) {
      let segActiveMs = seg.end - seg.start;
      for (const p of mergedPauses) {
        if (p.end <= seg.start) continue;
        if (p.start >= seg.end) break;
        const overlap = Math.min(seg.end, p.end) - Math.max(seg.start, p.start);
        if (overlap > 0) {
          segActiveMs -= overlap;
        }
      }
      if (segActiveMs > 0) {
        activeMs += segActiveMs;
      }
    }

    return Math.max(0, Math.round(activeMs / 1000));
  }

  calculateRemainingWorkingMinutes(
    now: Date,
    targetAt: Date,
    mode: SlaClockModeLike,
    holidays: Set<string>,
    policyInput?: Partial<BlockerSlaConfig> | OperatingHoursPolicyConfig | null,
  ): number {
    if (now.getTime() <= targetAt.getTime()) {
      const secs = this.calculateActiveElapsedSeconds(
        now,
        targetAt,
        mode,
        [],
        holidays,
        policyInput,
      );
      return Math.round(secs / 60);
    }

    const overrunSecs = this.calculateActiveElapsedSeconds(
      targetAt,
      now,
      mode,
      [],
      holidays,
      policyInput,
    );
    return -Math.round(overrunSecs / 60);
  }
}
