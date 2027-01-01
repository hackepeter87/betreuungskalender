import {
  dateKeysForInclusiveRange,
  dateKeysForTimedRange,
  type DateRangeEnumerationOptions
} from "../../shared/temporal";

export function localDate(value: string | Date): Date {
  if (value instanceof Date) return new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00`);
  return new Date(value);
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toMonthKey(date: Date): string {
  return toDateKey(date).slice(0, 7);
}

export function parseMonthKey(monthKey: string): Date {
  return new Date(`${monthKey}-01T12:00:00`);
}

export function formatMonth(monthKey: string, locale = "de-DE"): string {
  return dateFormatter(locale, {
    month: "long",
    year: "numeric"
  }).format(parseMonthKey(monthKey));
}

export function formatDate(value: string | Date, locale = "de-DE"): string {
  return dateFormatter(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(localDate(value));
}

export function formatShortDate(value: string | Date, locale = "de-DE"): string {
  return dateFormatter(locale, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit"
  }).format(localDate(value));
}

export function formatTime(value: string, locale = "de-DE"): string {
  return dateFormatter(locale, {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function formatDateTime(value: string | Date, locale = "de-DE"): string {
  const date = value instanceof Date ? value : new Date(value);
  return dateFormatter(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function addMonths(monthKey: string, amount: number): string {
  const date = parseMonthKey(monthKey);
  date.setMonth(date.getMonth() + amount);
  return toMonthKey(date);
}

export function daysInMonth(monthKey: string): number {
  const date = parseMonthKey(monthKey);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function enumerateDateKeys(
  start: string | Date,
  end: string | Date,
  options?: DateRangeEnumerationOptions
): string[] {
  return dateKeysForInclusiveRange(toDateKey(localDate(start)), toDateKey(localDate(end)), options);
}

export function addDays(dateKey: string, amount: number): string {
  const date = localDate(dateKey);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

export function daysBetween(startDate: string, endDate: string): number {
  return enumerateDateKeys(startDate, endDate).length;
}

export function countEntryOvernights(startDateTime: string, endDateTime: string): number {
  const start = localDate(startDateTime.slice(0, 10));
  const end = localDate(endDateTime.slice(0, 10));
  const difference = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  return Math.max(0, difference);
}

export function rangeForMonth(monthKey: string): { startDate: string; endDate: string } {
  return {
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(daysInMonth(monthKey)).padStart(2, "0")}`
  };
}

export function rangeForWeek(dateKey: string): { startDate: string; endDate: string } {
  const mondayOffset = (localDate(dateKey).getDay() + 6) % 7;
  return { startDate: addDays(dateKey, -mondayOffset), endDate: addDays(dateKey, 6 - mondayOffset) };
}

export function rangeForQuarter(monthKey: string): { startDate: string; endDate: string } {
  const anchor = parseMonthKey(monthKey);
  const quarterStartMonth = Math.floor(anchor.getMonth() / 3) * 3;
  const start = new Date(anchor.getFullYear(), quarterStartMonth, 1, 12);
  const end = new Date(anchor.getFullYear(), quarterStartMonth + 3, 0, 12);
  return { startDate: toDateKey(start), endDate: toDateKey(end) };
}

export function rangeForYear(year: number): { startDate: string; endDate: string } {
  return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
}

export function rangesOverlap(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string
): boolean {
  return firstStart <= secondEnd && firstEnd >= secondStart;
}

export function getCalendarDays(monthKey: string, { compactWeeks = false } = {}): Array<{
  dateKey: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}> {
  const first = parseMonthKey(monthKey);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - mondayOffset);
  const todayKey = toDateKey(new Date());
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate();
  const length = compactWeeks ? Math.ceil((mondayOffset + daysInMonth) / 7) * 7 : 42;

  return Array.from({ length }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const dateKey = toDateKey(date);
    return {
      dateKey,
      day: date.getDate(),
      inMonth: toMonthKey(date) === monthKey,
      isToday: dateKey === todayKey,
      isWeekend: date.getDay() === 0 || date.getDay() === 6
    };
  });
}

export function entryDateKeys(
  startDateTime: string,
  endDateTime: string,
  options?: DateRangeEnumerationOptions
): string[] {
  return dateKeysForTimedRange(startDateTime, endDateTime, options);
}

export function isWeekendDate(dateKey: string): boolean {
  const day = localDate(dateKey).getDay();
  return day === 0 || day === 6;
}

export function weekendKey(dateKey: string): string {
  const date = localDate(dateKey);
  const day = date.getDay();
  date.setDate(date.getDate() + (day === 0 ? -1 : day === 6 ? 0 : 6 - day));
  return toDateKey(date);
}

export function isWeekdayOvernight(startDateTime: string): boolean {
  const day = new Date(startDateTime).getDay();
  return day >= 1 && day <= 4;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(locale, options);
  formatterCache.set(key, formatter);
  return formatter;
}
