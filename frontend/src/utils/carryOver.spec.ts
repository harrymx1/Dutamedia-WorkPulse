import { describe, it, expect } from 'vitest';
import {
  formatCarryOverBadgeLabel,
  formatCarryOverReminder,
  isRecurringCarryOver,
} from './carryOver';

describe('carryOver helper utilities (Gelombang 1 — Highlight Carry-Over Berulang)', () => {
  it('identifies recurring carry-over starting at day 2', () => {
    expect(isRecurringCarryOver(0)).toBe(false);
    expect(isRecurringCarryOver(1)).toBe(false);
    expect(isRecurringCarryOver(2)).toBe(true);
    expect(isRecurringCarryOver(5)).toBe(true);
    expect(isRecurringCarryOver(undefined)).toBe(false);
  });

  it('formats clear Indonesian carry-over labels for day 1 and recurring days', () => {
    expect(formatCarryOverBadgeLabel(0)).toBe('');
    expect(formatCarryOverBadgeLabel(1)).toBe('Carry-Over · Hari ke-1');
    expect(formatCarryOverBadgeLabel(3)).toBe('Carry-Over Berulang · Hari ke-3');
  });

  it('returns gentle reminder only when carry-over recurs 2+ days', () => {
    expect(formatCarryOverReminder(1)).toBe('');
    expect(formatCarryOverReminder(2)).toContain('2 hari berturut-turut');
  });
});
