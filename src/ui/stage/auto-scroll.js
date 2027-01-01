// Scrolls the song by itself, at the pace of its duration. The person can scroll by hand at any time: it goes on from there.
import { elapsedAt, scrollAt } from '../../domain/stage.js';

/** `pace()` returns { seconds, speed } of the current song; `onend` is called at the end of it. */
export function createAutoScroll(
  element,
  { pace, onend, requestFrame = callback => window.requestAnimationFrame(callback) }
) {
  let running = false;
  let elapsed = 0;
  let placed = 0;
  let last = null;
  const page = () => ({ content: element.scrollHeight, view: element.clientHeight, seconds: pace().seconds });

  const step = now => {
    if (!running) return;
    const measures = page();
    if (Math.abs(element.scrollTop - placed) > 2) elapsed = elapsedAt(element.scrollTop, measures);
    // A long pause between frames (app in the background) does not make the song jump.
    elapsed += Math.min(0.25, last === null ? 0 : (now - last) / 1000) * pace().speed;
    last = now;
    element.scrollTop = scrollAt(elapsed, measures);
    placed = element.scrollTop;
    if (elapsed >= measures.seconds) {
      running = false;
      onend();
    } else requestFrame(step);
  };
  return {
    get running() {
      return running;
    },
    start() {
      if (running) return;
      running = true;
      last = null;
      if (element.scrollTop <= 0) elapsed = 0;
      placed = element.scrollTop;
      requestFrame(step);
    },
    stop() {
      running = false;
    },
    /** Back to the first line, for the next song. */
    reset() {
      elapsed = 0;
      element.scrollTop = 0;
      placed = 0;
    },
  };
}
