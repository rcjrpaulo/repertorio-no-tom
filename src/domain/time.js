// Durations: songs in minutes and seconds, shows in hours and minutes.

const MAX_SECONDS = 3600;
const pad = value => String(value).padStart(2, '0');

/** "3:45", "3'45", "3min45", "4" (minutes) -> seconds. Empty -> 0. null when it is not a duration up to one hour. */
export function parseDuration(text) {
  const raw = text.trim().toLowerCase();
  if (!raw) return 0;
  const match = /^(\d{1,2})(?:\s*(?::|'|’|min|m)\s*(\d{1,2})?\s*(?:"|”|''|s|seg)?)?$/.exec(raw);
  if (!match) return null;
  const seconds = Number(match[2] ?? 0);
  const total = Number(match[1]) * 60 + seconds;
  return seconds < 60 && total <= MAX_SECONDS ? total : null;
}

/** 225 -> "3:45"; 0 -> "" */
export const formatDuration = seconds =>
  seconds ? `${Math.floor(seconds / 60)}:${pad(Math.round(seconds % 60))}` : '';

/** 5400 -> "1h30"; 2700 -> "45 min"; 50 -> "1 min". Rounded to the nearest minute, never to zero. */
export function formatTotal(seconds) {
  if (seconds <= 0) return '0 min';
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${pad(minutes % 60)}`;
}
