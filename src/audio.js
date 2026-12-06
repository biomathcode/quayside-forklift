const STORAGE_KEY = 'quayside-muted';

function loadMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function createAudio() {
  let context = null;
  let master = null;
  let driveOsc = null;
  let driveGain = null;
  let liftOsc = null;
  let liftGain = null;
  let muted = loadMuted();
  let nextReverseBeep = 0;

  function ensureContext() {
    if (muted || context) return Boolean(context);
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      context = new AudioCtx();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);

      driveOsc = context.createOscillator();
      driveOsc.type = 'triangle';
      driveOsc.frequency.value = 54;
      driveGain = context.createGain();
      driveGain.gain.value = 0;
      driveOsc.connect(driveGain);
      driveGain.connect(master);
      driveOsc.start();

      liftOsc = context.createOscillator();
      liftOsc.type = 'sawtooth';
      liftOsc.frequency.value = 115;
      const liftFilter = context.createBiquadFilter();
      liftFilter.type = 'lowpass';
      liftFilter.frequency.value = 420;
      liftGain = context.createGain();
      liftGain.gain.value = 0;
      liftOsc.connect(liftFilter);
      liftFilter.connect(liftGain);
      liftGain.connect(master);
      liftOsc.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function unlock() {
    if (muted) return;
    if (!ensureContext()) return;
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }
  }

  function silence() {
    if (!context) return;
    const now = context.currentTime;
    driveGain?.gain.setTargetAtTime(0, now, 0.04);
    liftGain?.gain.setTargetAtTime(0, now, 0.04);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      localStorage.setItem(STORAGE_KEY, String(muted));
    } catch {
      // Ignore storage errors when browser storage is restricted.
    }
    if (muted) silence();
    else unlock();
    return muted;
  }

  function tone(frequency, duration, { type = 'sine', gain = 0.14, delay = 0, endFrequency = frequency } = {}) {
    if (muted || !context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    }
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function update({ speed = 0, lift = 0, active = false } = {}) {
    if (muted || !context || context.state !== 'running' || !active) {
      silence();
      return;
    }
    const now = context.currentTime;
    const absSpeed = Math.abs(speed);
    const targetDriveGain = absSpeed > 0.08 ? Math.min(0.09, 0.018 + absSpeed * 0.013) : 0;
    const targetDriveFreq = 52 + absSpeed * 18;
    driveOsc.frequency.setTargetAtTime(targetDriveFreq, now, 0.06);
    driveGain.gain.setTargetAtTime(targetDriveGain, now, 0.05);

    const targetLiftGain = lift ? 0.055 : 0;
    const targetLiftFreq = lift > 0 ? 150 : 98;
    liftOsc.frequency.setTargetAtTime(targetLiftFreq, now, 0.05);
    liftGain.gain.setTargetAtTime(targetLiftGain, now, 0.04);

    if (speed < -0.25 && now >= nextReverseBeep) {
      tone(980, 0.12, { type: 'square', gain: 0.06 });
      nextReverseBeep = now + 0.62;
    }
  }

  function playEffect(kind) {
    if (muted || !context || context.state !== 'running') return;
    if (kind === 'grab') {
      tone(220, 0.08, { type: 'triangle', gain: 0.16, endFrequency: 340 });
      tone(440, 0.07, { type: 'sine', gain: 0.09, delay: 0.04 });
    } else if (kind === 'place') {
      tone(150, 0.14, { type: 'triangle', gain: 0.22, endFrequency: 65 });
      tone(520, 0.09, { type: 'sine', gain: 0.08, delay: 0.05 });
    } else if (kind === 'bump') {
      tone(95, 0.16, { type: 'sawtooth', gain: 0.18, endFrequency: 42 });
    } else if (kind === 'warning') {
      tone(340, 0.09, { type: 'triangle', gain: 0.11 });
      tone(280, 0.11, { type: 'triangle', gain: 0.1, delay: 0.11 });
    } else if (kind === 'complete') {
      tone(440, 0.14, { type: 'triangle', gain: 0.14 });
      tone(554.37, 0.14, { type: 'triangle', gain: 0.14, delay: 0.11 });
      tone(659.25, 0.26, { type: 'triangle', gain: 0.16, delay: 0.22 });
    }
  }

  return {
    unlock,
    silence,
    setMuted,
    isMuted: () => muted,
    update,
    playEffect,
  };
}
