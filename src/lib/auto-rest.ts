const STORAGE_KEY = 'fitflow-auto-start-rest';

/** Whether ticking off a set starts the rest timer, on this device. On unless turned off. */
export const getAutoStartRest = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
};

export const saveAutoStartRest = (on: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked; the setting then stays at its default.
  }
};
