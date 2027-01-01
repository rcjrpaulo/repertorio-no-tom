// Visual and sound metronome. The beats come from the clock of the sound card, so they do not drift.
import { beatsBetween } from '../../domain/stage.js';

const WINDOW = 0.15; // seconds scheduled ahead
const TICK = 50; // ms between two checks

/** Short click: higher on the first beat of the bar. */
function click(audio, { time, accent }) {
  const oscillator = audio.createOscillator();
  const volume = audio.createGain();
  oscillator.frequency.value = accent ? 1500 : 1000;
  volume.gain.setValueAtTime(accent ? 0.6 : 0.35, time);
  volume.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(time);
  oscillator.stop(time + 0.06);
}

/** `onbeat(accent)` lights the indicator. Without Web Audio it still works, only in silence. */
export function createMetronome({ onbeat, AudioContext = window.AudioContext, now = () => performance.now() / 1000 }) {
  let audio = null;
  let timer = null;
  let playing = null;
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  /** Counts from now on. In silence until the browser lets the sound start, which it only does after a touch or a key. */
  const run = ({ bpm, beats, sound }) => {
    stop();
    const withSound = Boolean(sound && audio?.state === 'running');
    const clock = () => (withSound ? audio.currentTime : now());
    const start = clock() + 0.1;
    let scheduled = start;
    const schedule = () => {
      const current = clock();
      const until = current + WINDOW;
      // After a pause of the system, only the beats from now on are played.
      for (const beat of beatsBetween(Math.max(scheduled, current), until, { start, bpm, beats })) {
        if (withSound) click(audio, beat);
        setTimeout(() => timer !== null && onbeat(beat.accent), (beat.time - current) * 1000);
      }
      scheduled = Math.max(scheduled, until);
    };
    timer = setInterval(schedule, TICK);
    schedule();
  };
  const wake = async () => {
    if (!audio || audio.state === 'running') return;
    try {
      await audio.resume();
      if (timer !== null) run(playing);
    } catch {
      // The stage was closed before the sound could start.
    }
  };
  return {
    start(options) {
      playing = options;
      if (options.sound && AudioContext) audio ??= new AudioContext();
      run(options);
      if (options.sound) wake();
    },
    stop,
    /** Called at each touch: the browser may have kept the sound blocked until then. */
    wake,
    close() {
      stop();
      audio?.close();
      audio = null;
    },
  };
}
