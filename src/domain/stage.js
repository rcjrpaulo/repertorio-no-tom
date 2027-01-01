// Stage mode: where the page should be at each moment of the song, and when each beat falls.

/** Sizes of the letters on the stage, in rem. */
export const STAGE_SIZES = [1, 1.25, 1.5, 1.8, 2.2, 2.7, 3.2];
/** Used for the scroll when the song has no duration. */
export const DEFAULT_SECONDS = 210;
/** Speeds the person can choose during the song. */
export const SPEEDS = [0.5, 0.65, 0.8, 1, 1.25, 1.5, 2];

/** The line being sung stays at this height of the screen, so that there is always music to read ahead. */
const READING_POINT = 0.35;

const limit = ({ content, view }) => Math.max(0, content - view);

/** Scroll position (px) after `elapsed` seconds. It waits while the first lines are sung and stops at the end. */
export const scrollAt = (elapsed, { content, view, seconds }) =>
  Math.min(limit({ content, view }), Math.max(0, (content * elapsed) / seconds - view * READING_POINT));

/** The moment of the song that matches a scroll position: when the person scrolls by hand, the song goes on from there. */
export const elapsedAt = (position, { content, view, seconds }) =>
  position <= 0 || !content ? 0 : ((position + view * READING_POINT) / content) * seconds;

/** Beats between two moments (in seconds) of a metronome that started at `start`: [{ time, accent }]. */
export function beatsBetween(from, until, { start, bpm, beats }) {
  const interval = 60 / bpm;
  const list = [];
  for (let index = Math.max(0, Math.floor((from - start) / interval)); ; index++) {
    const time = start + index * interval;
    if (time >= until) return list;
    if (time >= from) list.push({ time, accent: index % beats === 0 });
  }
}

/** What a key (or a Bluetooth pedal, which types these keys) does on the stage. */
const KEYS = {
  ArrowRight: 'next',
  ArrowLeft: 'previous',
  PageDown: 'forward',
  ArrowDown: 'forward',
  PageUp: 'back',
  ArrowUp: 'back',
  Escape: 'leave',
};
export const stageAction = key => (Object.hasOwn(KEYS, key) ? KEYS[key] : null);
