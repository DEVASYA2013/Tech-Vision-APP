import { Student } from '../types';
import { getTodayDateString } from './formatters';

export type BirthdayTier = 'today' | 'within_3_days' | 'cycle_15_days' | 'later';

export interface ParsedBirthDate {
  birthYear: number | null;
  birthMonth: number; // 1-12
  birthDay: number; // 1-31
  raw: string;
}

export interface StudentBirthdayInfo {
  student: Student;
  parsed: ParsedBirthDate;
  nextBirthdayStr: string; // YYYY-MM-DD
  formattedBirthDate: string; // e.g. "15 Mar 2005" or "15 Mar"
  formattedNextDate: string; // e.g. "15 Mar 2026"
  daysLeft: number; // 0 = today, 1 = tomorrow...
  turningAge: number | null;
  tier: BirthdayTier;
  inActiveCycle: boolean;
}

export interface BirthdayCycleWindow {
  todayStr: string;
  todayFormatted: string;
  cycleStartStr: string;
  cycleEndStr: string;
  cycleLabel: string;
  cycleModeDescription: string;
  isCycleBoundaryDay: boolean; // true on 15th or last day of month
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function toYMD(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function formatDayMonth(day: number, month: number, year?: number | null): string {
  const dStr = String(day).padStart(2, '0');
  const mStr = String(month).padStart(2, '0');
  if (year && year >= 1900 && year <= 2100) {
    return `${dStr}/${mStr}/${year}`;
  }
  return `${dStr}/${mStr}`;
}

/**
 * Parses YYYY-MM-DD, DD-MM-YYYY, or DD/MM/YYYY into normalized birth date parts.
 */
export function parseBirthDate(dob?: string): ParsedBirthDate | null {
  if (!dob || typeof dob !== 'string') return null;
  const trimmed = dob.trim();
  if (!trimmed) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { birthYear: year, birthMonth: month, birthDay: day, raw: trimmed };
    }
  }

  // 2. DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { birthYear: year, birthMonth: month, birthDay: day, raw: trimmed };
    }
  }

  // 3. Fallback Date parse
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return {
      birthYear: parsed.getFullYear(),
      birthMonth: parsed.getMonth() + 1,
      birthDay: parsed.getDate(),
      raw: trimmed,
    };
  }

  return null;
}

/**
 * Computes the active 15-day / half-month reminder window:
 * - On the last day of month M (e.g. 31 Jan): reminds 1st to 15th of next month (M+1).
 * - On days 1..14 of month M: continues reminding remaining days up to 15th of month M.
 * - On the 15th of month M (e.g. 15 Feb): reminds 16th to last day of month M (28/29/30/31).
 * - On days 16..(lastDay - 1) of month M (e.g. 25 Mar): continues reminding remaining days up to last day of month M.
 */
export function getActiveBirthdayCycleWindow(todayOverride?: string): BirthdayCycleWindow {
  const todayStr =
    todayOverride && /^\d{4}-\d{2}-\d{2}$/.test(todayOverride)
      ? todayOverride
      : getTodayDateString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const lastDay = getDaysInMonth(y, m);

  let cycleStartStr: string;
  let cycleEndStr: string;
  let cycleLabel: string;
  let cycleModeDescription: string;
  let isCycleBoundaryDay = false;

  if (d === lastDay) {
    // Last day of month -> preview next month's 1st to 15th
    const nextMonth = m === 12 ? 1 : m + 1;
    const nextYear = m === 12 ? y + 1 : y;
    const startDisplay = formatDayMonth(1, nextMonth, nextYear);
    const endDisplay = formatDayMonth(15, nextMonth, nextYear);
    cycleStartStr = toYMD(nextYear, nextMonth, 1);
    cycleEndStr = toYMD(nextYear, nextMonth, 15);
    cycleLabel = `${startDisplay} – ${endDisplay}`;
    cycleModeDescription = `Month-end schedule active: showing birthdays for ${startDisplay} to ${endDisplay} (plus today & next 3 days).`;
    isCycleBoundaryDay = true;
  } else if (d < 15) {
    // Days 1..14 -> continuing 1st-half cycle up to 15th
    const startDisplay = formatDayMonth(1, m, y);
    const endDisplay = formatDayMonth(15, m, y);
    cycleStartStr = todayStr;
    cycleEndStr = toYMD(y, m, 15);
    cycleLabel = `${startDisplay} – ${endDisplay}`;
    cycleModeDescription = `First-half cycle active: showing birthdays through ${endDisplay}.`;
  } else if (d === 15) {
    // 15th of month -> 16th through end of current month
    const startDisplay = formatDayMonth(16, m, y);
    const endDisplay = formatDayMonth(lastDay, m, y);
    cycleStartStr = toYMD(y, m, 16);
    cycleEndStr = toYMD(y, m, lastDay);
    cycleLabel = `${startDisplay} – ${endDisplay}`;
    cycleModeDescription = `Mid-month schedule active: showing birthdays from ${startDisplay} to ${endDisplay} (plus today & next 3 days).`;
    isCycleBoundaryDay = true;
  } else {
    // Days 16..(lastDay - 1) -> continuing second-half cycle through end of current month
    const cycleStartDisplay = formatDayMonth(16, m, y);
    const todayDisplay = formatDayMonth(d, m, y);
    const endDisplay = formatDayMonth(lastDay, m, y);
    cycleStartStr = todayStr;
    cycleEndStr = toYMD(y, m, lastDay);
    cycleLabel = `${cycleStartDisplay} – ${endDisplay}`;
    cycleModeDescription = `Second-half cycle continuing: showing remaining birthdays from ${todayDisplay} to ${endDisplay}.`;
  }

  return {
    todayStr,
    todayFormatted: formatDayMonth(d, m, y),
    cycleStartStr,
    cycleEndStr,
    cycleLabel,
    cycleModeDescription,
    isCycleBoundaryDay,
  };
}

function parseYMDToUTC(ymd: string): number {
  const [yr, mo, da] = ymd.split('-').map(Number);
  return Date.UTC(yr, mo - 1, da);
}

export function getStudentBirthdayInfo(
  student: Student,
  cycleWindow: BirthdayCycleWindow
): StudentBirthdayInfo | null {
  const parsed = parseBirthDate(student.dateOfBirth);
  if (!parsed) return null;

  const [todayY] = cycleWindow.todayStr.split('-').map(Number);
  const todayUTC = parseYMDToUTC(cycleWindow.todayStr);
  const cycleStartUTC = parseYMDToUTC(cycleWindow.cycleStartStr);
  const cycleEndUTC = parseYMDToUTC(cycleWindow.cycleEndStr);

  // Next upcoming birthday date (handling Feb 29 on non-leap years as Feb 28)
  const clampedThisYearDay = Math.min(
    parsed.birthDay,
    getDaysInMonth(todayY, parsed.birthMonth)
  );
  let targetYear = todayY;
  let nextStr = toYMD(targetYear, parsed.birthMonth, clampedThisYearDay);
  let nextUTC = parseYMDToUTC(nextStr);

  if (nextUTC < todayUTC) {
    targetYear = todayY + 1;
    const clampedNextYearDay = Math.min(
      parsed.birthDay,
      getDaysInMonth(targetYear, parsed.birthMonth)
    );
    nextStr = toYMD(targetYear, parsed.birthMonth, clampedNextYearDay);
    nextUTC = parseYMDToUTC(nextStr);
  }

  const daysLeft = Math.round((nextUTC - todayUTC) / MS_PER_DAY);
  const inActiveCycle = nextUTC >= cycleStartUTC && nextUTC <= cycleEndUTC;

  let tier: BirthdayTier = 'later';
  if (daysLeft === 0) {
    tier = 'today';
  } else if (daysLeft >= 1 && daysLeft <= 3) {
    tier = 'within_3_days';
  } else if (inActiveCycle) {
    tier = 'cycle_15_days';
  }

  const turningAge =
    parsed.birthYear && parsed.birthYear >= 1920 && parsed.birthYear <= targetYear
      ? targetYear - parsed.birthYear
      : null;

  return {
    student,
    parsed,
    nextBirthdayStr: nextStr,
    formattedBirthDate: formatDayMonth(parsed.birthDay, parsed.birthMonth, parsed.birthYear),
    formattedNextDate: formatDayMonth(
      Number(nextStr.split('-')[2]),
      Number(nextStr.split('-')[1]),
      Number(nextStr.split('-')[0])
    ),
    daysLeft,
    turningAge,
    tier,
    inActiveCycle,
  };
}

export function categorizeStudentBirthdays(
  students: Student[],
  todayOverride?: string
): {
  cycle: BirthdayCycleWindow;
  todayBirthdays: StudentBirthdayInfo[];
  soonBirthdays: StudentBirthdayInfo[];
  cycleBirthdays: StudentBirthdayInfo[];
  allWithDob: StudentBirthdayInfo[];
  missingDobStudents: Student[];
} {
  const cycle = getActiveBirthdayCycleWindow(todayOverride);
  const allWithDob: StudentBirthdayInfo[] = [];
  const missingDobStudents: Student[] = [];

  for (const s of students) {
    const info = getStudentBirthdayInfo(s, cycle);
    if (info) {
      allWithDob.push(info);
    } else {
      missingDobStudents.push(s);
    }
  }

  allWithDob.sort((a, b) => {
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return a.student.fullName.localeCompare(b.student.fullName);
  });

  const todayBirthdays = allWithDob.filter((b) => b.tier === 'today');
  const soonBirthdays = allWithDob.filter((b) => b.tier === 'within_3_days');
  const cycleBirthdays = allWithDob.filter((b) => b.tier === 'cycle_15_days');

  return {
    cycle,
    todayBirthdays,
    soonBirthdays,
    cycleBirthdays,
    allWithDob,
    missingDobStudents,
  };
}

export function formatWhatsAppPhone(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildBirthdayWhatsAppMessage(
  student: Student,
  instituteName?: string,
  _phone?: string,
  _daysLeft = 0
): string {
  const className = instituteName?.trim() || 'Tech Vision Computer Class';
  const studentName = student.fullName?.trim() || 'Student';

  const lines = [
    `Happy Birthday! 🎂 *${studentName}*`,
    '',
    `New Year of Life, New Dreams, New Goals, and New Achievements!`,
    '',
    `May you continue to learn, grow, and achieve great things in life. Keep shining and make us proud! 🌟`,
    '',
    `Best Regards,`,
    '',
    className,
    '',
    `– Learn Today, Earn Tomorrow!`,
  ];

  return lines.join('\n');
}
