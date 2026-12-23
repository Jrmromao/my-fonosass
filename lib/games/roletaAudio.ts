/**
 * Sons da Roleta dos Fonemas, sintetizados com Web Audio (sem arquivos de áudio).
 * O AudioContext só é criado dentro do gesto do usuário (clique em girar).
 */
export interface RoletaAudio {
  playTick: (pitch?: number) => void;
  playWin: () => void;
  dispose: () => void;
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const withWebkit = window as unknown as {
    webkitAudioContext?: AudioContextCtor;
  };
  return window.AudioContext ?? withWebkit.webkitAudioContext ?? null;
}

export function createRoletaAudio(): RoletaAudio | null {
  const AudioCtor = getAudioContextCtor();
  if (!AudioCtor) return null;

  let context: AudioContext | null = null;

  const ensureContext = () => {
    if (!context) context = new AudioCtor();
    if (context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
    return context;
  };

  const playTick = (pitch = 1) => {
    try {
      const audio = ensureContext();
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(720 * pitch, now + 0.035);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.13, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Som é opcional; nunca deve quebrar o jogo.
    }
  };

  const playWin = () => {
    try {
      const audio = ensureContext();
      const now = audio.currentTime;
      // Dó maior arpejado: C5 · E5 · G5 · C6
      const notes = [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((frequency, index) => {
        const start = now + index * 0.085;
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(frequency, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(start);
        osc.stop(start + 0.34);
      });
    } catch {
      // Som é opcional; nunca deve quebrar o jogo.
    }
  };

  const dispose = () => {
    if (context) {
      void context.close().catch(() => undefined);
      context = null;
    }
  };

  return { playTick, playWin, dispose };
}
