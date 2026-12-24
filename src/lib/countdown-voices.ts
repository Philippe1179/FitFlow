/** Each voice has clips 1.wav to 5.wav and preview.mp3 in public/audio/countdown/<id>/. */
export const COUNTDOWN_VOICES = [
  { id: 'heart', name: 'Heart', description: 'American, female' },
  { id: 'bella', name: 'Bella', description: 'American, female' },
  { id: 'michael', name: 'Michael', description: 'American, male' },
  { id: 'puck', name: 'Puck', description: 'American, male' },
  { id: 'george', name: 'George', description: 'British, male' },
  { id: 'isabella', name: 'Isabella', description: 'British, female' },
] as const;

export type CountdownVoiceId = (typeof COUNTDOWN_VOICES)[number]['id'];

const DEFAULT_VOICE: CountdownVoiceId = 'heart';
const STORAGE_KEY = 'fitflow-countdown-voice';

export const countdownClipUrl = (voice: CountdownVoiceId, file: string) =>
  `/audio/countdown/${voice}/${file}`;

/** The voice chosen on this device. */
export const getCountdownVoice = (): CountdownVoiceId => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return COUNTDOWN_VOICES.find((v) => v.id === saved)?.id ?? DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
};

export const saveCountdownVoice = (voice: CountdownVoiceId) => {
  try {
    localStorage.setItem(STORAGE_KEY, voice);
  } catch {
    // Storage can be blocked; the choice then lasts only until the default is read again.
  }
};
