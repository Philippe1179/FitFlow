import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Browser features that jsdom doesn't have.
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', FakeResizeObserver);
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;

const audioNode = () => ({
  connect: () => {},
  disconnect: () => {},
  start: () => {},
  stop: () => {},
  gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
  frequency: { value: 0, setValueAtTime() {} },
});
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  resume = async () => {};
  close = async () => {};
  createGain = audioNode;
  createOscillator = audioNode;
  createBufferSource = audioNode;
  createBuffer = () => ({ getChannelData: () => new Float32Array(1) });
  decodeAudioData = async () => ({ duration: 1 });
}
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('AudioContext', FakeAudioContext);
vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});
