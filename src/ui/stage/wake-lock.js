// Keeps the screen on during the show, where the browser allows it.

/**
 * `onchange(state)` receives 'on', 'unsupported' or 'refused' (low battery, power saving mode). The system drops the lock
 * when the app goes to the background, so it is asked again on the way back.
 */
export function keepScreenOn(
  onchange,
  { api = navigator.wakeLock, page = document, shell = globalThis.AndroidShell } = {}
) {
  if (shell) {
    // Inside the Android app the window itself stays on, and Android resumes it after the background.
    shell.keepScreenOn(true);
    onchange('on');
    return () => shell.keepScreenOn(false);
  }
  let lock = null;
  let active = true;
  const request = async () => {
    if (!active || page.visibilityState === 'hidden') return;
    try {
      const granted = await api.request('screen');
      if (!active) return void granted.release();
      lock = granted;
      onchange('on');
    } catch {
      onchange('refused');
    }
  };
  if (api) {
    page.addEventListener('visibilitychange', request);
    request();
  } else onchange('unsupported');
  return () => {
    active = false;
    page.removeEventListener('visibilitychange', request);
    lock?.release();
    lock = null;
  };
}
