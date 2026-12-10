/**
 * Parses a timestamp string (`HH:MM:SS.mmm`, `MM:SS.mmm`, `HH:MM:SS,mmm`, `MM:SS`, or seconds) into milliseconds.
 */
export function parseTimestamp(raw: string): number | null {
  const input = raw.trim();
  if (!input) {
    return null;
  }

  // Plain numeric seconds (e.g., "83.5" or "120")
  if (/^\d+(?:[.,]\d+)?$/.test(input)) {
    const seconds = Number(input.replace(',', '.'));
    return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : null;
  }

  const match = input.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?(?:[.,](\d{1,3}))?$/);
  if (!match) {
    return null;
  }

  const [, part1, part2, part3, frac] = match;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (part3 !== undefined) {
    hours = Number(part1);
    minutes = Number(part2);
    seconds = Number(part3);
  } else {
    minutes = Number(part1);
    seconds = Number(part2);
  }

  if (minutes >= 60 || seconds >= 60) {
    return null;
  }

  const millis = frac ? Number(frac.padEnd(3, '0')) : 0;
  return ((hours * 3600 + minutes * 60 + seconds) * 1000) + millis;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function pad3(value: number): string {
  return String(value).padStart(3, '0');
}

/**
 * Formats milliseconds for compact UI display (e.g., `01:23.4` or `1:02:03.4`).
 */
export function formatDisplayTime(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const tenths = Math.floor((safeMs % 1000) / 100);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${pad2(minutes)}:${pad2(seconds)}.${tenths}`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}.${tenths}`;
}

/**
 * Formats milliseconds for precise inline editing (`MM:SS.mmm` or `HH:MM:SS.mmm`).
 */
export function formatEditableTimestamp(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const millis = safeMs % 1000;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}.${pad3(millis)}`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}.${pad3(millis)}`;
}

/**
 * Formats milliseconds in standard SRT (`HH:MM:SS,mmm`) or VTT (`HH:MM:SS.mmm`) notation.
 */
export function formatSubtitleTimestamp(ms: number, separator: ',' | '.' = '.'): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const millis = safeMs % 1000;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}${separator}${pad3(millis)}`;
}
