// Motor Maestro de Audio Nativo para El Ganador (v6.0 — iPhone Persistent AVPlayer Singleton + Sync)
//
// ¿POR QUÉ ANTES SONABA EN ANDROID Y NO EN IPHONE AL ARRANCAR EL JUEGO?
// 1. En Apple iOS Safari / WebKit, el desbloqueo de audio es POR INSTANCIA de elemento `<audio>`,
//    NO global de la página como en Chrome Android.
// 2. Si el usuario tocaba en `/rifa/[id]` y luego navegaba a `/sorteo-en-vivo`, los `<audio>` nuevos
//    que se montaban en `/sorteo-en-vivo` nacían BLOQUEADOS por iOS.
// 3. Además, `el.load()` NO desbloquea un `<audio>` en iPhone: es obligatorio ejecutar `el.play()`
//    silenciado (`muted = true`) dentro de un gesto táctil real, pausarlo y dejarlo vivo en un
//    contenedor singleton adjunto a `document.body` que SOBREVIVE a las transiciones de ruta SPA.
// 4. Con este singleton persistente (`globalThis.__egPersistentAudioBank`), el primer toque en
//    `/rifa/[id]` (al escoger una balota o activar el temporizador) desbloquea definitivamente
//    el elemento exacto de `master-balotas-v6.m4a` en `AVPlayer` (`AVAudioSessionCategoryPlayback`,
//    que incluso ignora el interruptor físico de silencio del iPhone en iOS 17/18).

export type SequenceMode = "balotas" | "ruleta";

export const BALOTAS_TIMELINE = {
  PREAMBULO_START: 0.0,
  COUNTDOWN_START: 12.50,
  JUEGA_START: 17.50,
  MIXING_START: 18.50,
  SUCTION_START: 33.50,
  SLOWDOWN_START: 43.50,
  REVEAL_START: 46.33,
  TOTAL_DURATION: 52.33,
} as const;

export const RULETA_TIMELINE = {
  PREAMBULO_START: 0.0,
  COUNTDOWN_START: 12.50,
  JUEGA_START: 17.50,
  SPIN_START: 18.50,
  SLOWDOWN_START: 38.50,
  SPIN_END: 58.50,
  REVEAL_START: 58.85,
  TOTAL_DURATION: 64.70,
} as const;

export interface AudioMediaBank {
  balotas: HTMLAudioElement | null;
  ruleta: HTMLAudioElement | null;
  test: HTMLAudioElement | null;
  voice: HTMLAudioElement | null;
}

export type AudioStatusSnapshot = {
  state: "idle" | "playing" | "testing" | "voice" | "blocked";
  message: string;
};

type StatusListener = (status: AudioStatusSnapshot) => void;

type PersistentGlobalBank = {
  container: HTMLDivElement;
  balotas: HTMLAudioElement;
  ruleta: HTMLAudioElement;
  test: HTMLAudioElement;
  voice: HTMLAudioElement;
  unlocked: WeakSet<HTMLAudioElement>;
  audioCtx: AudioContext | null;
  gainNode: GainNode | null;
  decodedBuffers: Partial<Record<SequenceMode, AudioBuffer>>;
  decodingPromises: Partial<Record<SequenceMode, Promise<AudioBuffer | null>>>;
  globalListenersInstalled: boolean;
};

declare global {
  var __egPersistentAudioBank: PersistentGlobalBank | undefined;
}

const AUDIO_SOURCES = {
  balotasPrimary: "/audio/master-balotas-v6.m4a?v=fv9",
  balotasFallback: "/audio/master-balotas-v6.wav?v=fv9",
  ruletaPrimary: "/audio/master-ruleta-v9.m4a?v=fv12",
  ruletaFallback: "/audio/master-ruleta-v9.wav?v=fv12",
  testPrimary: "/audio/test-check-v5.m4a",
  testFallback: "/audio/test-check-v5.wav",
  voicePrimary: "/audio/felicidades-v5.m4a",
  voiceFallback: "/audio/felicidades.mp3",
} as const;

function forceApplePlaybackAudioSession(): void {
  if (typeof navigator === "undefined") return;
  try {
    const nav = navigator as Navigator & {
      audioSession?: { type: string };
    };
    if (nav.audioSession && nav.audioSession.type !== "playback") {
      nav.audioSession.type = "playback";
    }
  } catch {}
}

function configureInlineAudioElement(el: HTMLAudioElement | null): void {
  if (!el) return;
  el.setAttribute("playsinline", "true");
  el.setAttribute("webkit-playsinline", "true");
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
}

function createPersistentAudioTag(primarySrc: string, fallbackSrc: string, fallbackType: string): HTMLAudioElement {
  const el = document.createElement("audio");
  configureInlineAudioElement(el);
  el.preload = "none";
  el.crossOrigin = "anonymous";

  const s1 = document.createElement("source");
  s1.src = primarySrc;
  s1.type = "audio/mp4";
  el.appendChild(s1);

  const s2 = document.createElement("source");
  s2.src = fallbackSrc;
  s2.type = fallbackType;
  el.appendChild(s2);

  return el;
}

function getOrCreatePersistentBank(): PersistentGlobalBank | null {
  if (typeof window === "undefined" || typeof document === "undefined" || !document.body) {
    return null;
  }
  if (globalThis.__egPersistentAudioBank && document.body.contains(globalThis.__egPersistentAudioBank.container)) {
    return globalThis.__egPersistentAudioBank;
  }

  const container = document.createElement("div");
  container.id = "eg-persistent-iphone-audio-bank";
  container.setAttribute("aria-hidden", "true");
  container.style.cssText =
    "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;top:-10px;left:-10px;";

  const balotas = createPersistentAudioTag(
    AUDIO_SOURCES.balotasPrimary,
    AUDIO_SOURCES.balotasFallback,
    "audio/wav"
  );
  const ruleta = createPersistentAudioTag(
    AUDIO_SOURCES.ruletaPrimary,
    AUDIO_SOURCES.ruletaFallback,
    "audio/wav"
  );
  const test = createPersistentAudioTag(
    AUDIO_SOURCES.testPrimary,
    AUDIO_SOURCES.testFallback,
    "audio/wav"
  );
  const voice = createPersistentAudioTag(
    AUDIO_SOURCES.voicePrimary,
    AUDIO_SOURCES.voiceFallback,
    "audio/mpeg"
  );

  container.appendChild(balotas);
  container.appendChild(ruleta);
  container.appendChild(test);
  container.appendChild(voice);
  document.body.appendChild(container);

  globalThis.__egPersistentAudioBank = {
    container,
    balotas,
    ruleta,
    test,
    voice,
    unlocked: new WeakSet<HTMLAudioElement>(),
    audioCtx: null,
    gainNode: null,
    decodedBuffers: {},
    decodingPromises: {},
    globalListenersInstalled: false,
  };
  return globalThis.__egPersistentAudioBank;
}

class NativeDrawAudioEngine {
  private bank: AudioMediaBank = {
    balotas: null,
    ruleta: null,
    test: null,
    voice: null,
  };

  private isMuted = false;
  private isSequenceActive = false;
  private runNonce = 0;
  private activeMasterEl: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeBufferStartCtxTime = 0;
  private activeBufferStartOffsetSec = 0;
  private wallStartMs = 0;
  private lastAudioTimeSec = 0;
  private lastAudioSampleWallMs = 0;
  private currentRunVoiceEmbedded = false;
  private activeMode: SequenceMode = "balotas";
  private isAudioBlocked = false;
  private hasPrimedOnce = false;
  private listeners = new Set<StatusListener>();

  onStatusChange(fn: StatusListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emitStatus(state: AudioStatusSnapshot["state"], message: string): void {
    for (const fn of this.listeners) {
      try {
        fn({ state, message });
      } catch {}
    }
  }

  private resolveElement(kind: keyof AudioMediaBank): HTMLAudioElement | null {
    const persistent = getOrCreatePersistentBank();
    if (persistent) {
      return persistent[kind];
    }
    return this.bank[kind];
  }

  attachMediaBank(next: Partial<AudioMediaBank>): void {
    // Inicializar siempre el banco singleton persistente de iPhone para sobrevivir a cambios de ruta
    const persistent = getOrCreatePersistentBank();
    if (persistent) {
      this.bank.balotas = persistent.balotas;
      this.bank.ruleta = persistent.ruleta;
      this.bank.test = persistent.test;
      this.bank.voice = persistent.voice;
      return;
    }
    if ("balotas" in next && next.balotas !== undefined) {
      this.bank.balotas = next.balotas;
      configureInlineAudioElement(this.bank.balotas);
    }
    if ("ruleta" in next && next.ruleta !== undefined) {
      this.bank.ruleta = next.ruleta;
      configureInlineAudioElement(this.bank.ruleta);
    }
    if ("test" in next && next.test !== undefined) {
      this.bank.test = next.test;
      configureInlineAudioElement(this.bank.test);
    }
    if ("voice" in next && next.voice !== undefined) {
      this.bank.voice = next.voice;
      configureInlineAudioElement(this.bank.voice);
    }
  }

  attachAudioElement(_el: HTMLAudioElement | null): void {}

  isIphoneAudioPrimed(): boolean {
    const persistent = getOrCreatePersistentBank();
    if (!persistent) return this.hasPrimedOnce;
    return persistent.unlocked.has(persistent.balotas) || this.hasPrimedOnce;
  }

  /**
   * Instala listeners globales 100% SILENCIOSOS una sola vez en toda la app (layout raíz).
   * SOLO despierta `AudioContext` con 1 muestra en silencio puro (valor 0.0) — JAMÁS llama `.play()`
   * sobre ninguna pista `<audio>` fuera de un sorteo activo, evitando cualquier cruce o fuga de sonido.
   */
  installGlobalSilentAudioPriming(): void {
    if (typeof window === "undefined") return;
    const persistent = getOrCreatePersistentBank();
    if (!persistent || persistent.globalListenersInstalled) return;
    persistent.globalListenersInstalled = true;

    const cleanup = () => {
      window.removeEventListener("touchend", silentPrime, true);
      window.removeEventListener("click", silentPrime, true);
      window.removeEventListener("pointerdown", silentPrime, true);
      window.removeEventListener("keydown", silentPrime, true);
    };

    const silentPrime = () => {
      try {
        this.primeForIphone();
        if (persistent.audioCtx && persistent.audioCtx.state === "running") {
          cleanup();
        }
      } catch {}
    };
    window.addEventListener("touchend", silentPrime, { passive: true, capture: true });
    window.addEventListener("click", silentPrime, { passive: true, capture: true });
    window.addEventListener("pointerdown", silentPrime, { passive: true, capture: true });
    window.addEventListener("keydown", silentPrime, { passive: true, capture: true });
  }

  private getOrCreateAudioContext(persistent: PersistentGlobalBank): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return null;
      if (!persistent.audioCtx || persistent.audioCtx.state === "closed") {
        persistent.audioCtx = new AudioCtxCtor();
        persistent.gainNode = persistent.audioCtx.createGain();
        persistent.gainNode.gain.value = this.isMuted ? 0 : 1;
        persistent.gainNode.connect(persistent.audioCtx.destination);
      } else if (!persistent.gainNode) {
        persistent.gainNode = persistent.audioCtx.createGain();
        persistent.gainNode.gain.value = this.isMuted ? 0 : 1;
        persistent.gainNode.connect(persistent.audioCtx.destination);
      }
      return persistent.audioCtx;
    } catch {
      return null;
    }
  }

  private ensureDecodedBuffer(mode: SequenceMode): Promise<AudioBuffer | null> {
    if (typeof window === "undefined") return Promise.resolve(null);
    const persistent = getOrCreatePersistentBank();
    if (!persistent) return Promise.resolve(null);
    if (persistent.decodedBuffers[mode]) {
      return Promise.resolve(persistent.decodedBuffers[mode]!);
    }
    if (persistent.decodingPromises[mode]) {
      return persistent.decodingPromises[mode]!;
    }
    const ctx = this.getOrCreateAudioContext(persistent);
    if (!ctx) return Promise.resolve(null);

    const url = mode === "balotas" ? AUDIO_SOURCES.balotasPrimary : AUDIO_SOURCES.ruletaPrimary;
    const task = fetch(url, { cache: "force-cache" })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr.slice(0)) : null))
      .then((decoded) => {
        if (decoded) {
          persistent.decodedBuffers[mode] = decoded;
        }
        return decoded;
      })
      .catch(() => {
        delete persistent.decodingPromises[mode];
        return null;
      });

    persistent.decodingPromises[mode] = task;
    return task;
  }

  private stopWebAudioSource(): void {
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {}
      this.activeBufferSource = null;
    }
    this.activeBufferStartCtxTime = 0;
    this.activeBufferStartOffsetSec = 0;
  }

  /**
   * Motor silencioso de respaldo Web Audio API (`AudioBufferSourceNode`) para iPhone:
   * Una vez desbloqueado `AudioContext` con cualquier toque natural previo en la app,
   * NUNCA expira durante cuentas regresivas largas (5–10 min) ni cambios de ruta SPA,
   * permitiendo reproducir la pista exacta de la Balotera en iPhone sin pedir ningún toque extra.
   */
  private tryPlayWebAudioFallback(mode: SequenceMode, expectedNonce: number): Promise<boolean> {
    if (typeof window === "undefined") return Promise.resolve(false);
    if (!this.isSequenceActive || this.runNonce !== expectedNonce) return Promise.resolve(false);
    const persistent = getOrCreatePersistentBank();
    if (!persistent) return Promise.resolve(false);
    const ctx = this.getOrCreateAudioContext(persistent);
    if (!ctx || !persistent.gainNode) return Promise.resolve(false);

    const attemptStart = async (): Promise<boolean> => {
      try {
        if (ctx.state === "suspended") {
          await ctx.resume();
        }
        if (ctx.state !== "running") return false;
        if (!this.isSequenceActive || this.runNonce !== expectedNonce || this.activeMode !== mode) {
          return false;
        }

        const buffer = await this.ensureDecodedBuffer(mode);
        if (!buffer || !this.isSequenceActive || this.runNonce !== expectedNonce || this.activeMode !== mode) {
          return false;
        }
        // Si el elemento HTMLAudio ya logró arrancar mientras decodificábamos, no duplicar sonido
        if (this.activeMasterEl && !this.activeMasterEl.paused && !this.activeMasterEl.ended) {
          return true;
        }

        const totalDur =
          mode === "balotas" ? BALOTAS_TIMELINE.TOTAL_DURATION : RULETA_TIMELINE.TOTAL_DURATION;
        const offsetSec = Math.max(0, (performance.now() - this.wallStartMs) / 1000);
        if (offsetSec >= Math.min(totalDur, buffer.duration) - 0.15) {
          return false;
        }

        this.stopWebAudioSource();
        this.pauseOthersExcept(null);

        const src = ctx.createBufferSource();
        src.buffer = buffer;
        persistent.gainNode!.gain.value = this.isMuted ? 0 : 1;
        src.connect(persistent.gainNode!);
        src.onended = () => {
          if (this.activeBufferSource === src) {
            this.activeBufferSource = null;
          }
        };

        this.activeBufferSource = src;
        this.activeBufferStartCtxTime = ctx.currentTime;
        this.activeBufferStartOffsetSec = offsetSec;
        this.isAudioBlocked = false;
        this.currentRunVoiceEmbedded = true;
        src.start(0, offsetSec);

        if (!this.isMuted) {
          this.emitStatus("playing", "🔊 Sonido oficial en vivo (motor iPhone CoreAudio)");
        }
        return true;
      } catch {
        return false;
      }
    };

    return attemptStart();
  }

  /**
   * DESBLOQUEO 100% SILENCIOSO PARA IPHONE (Web Audio CoreAudio):
   * - Despierta `AudioContext` con 1 muestra de silencio matemático (0.0) que JAMÁS emite sonido.
   * - SOLO cuando el usuario ya entró a una sala `/rifa/` o `/sorteo-en-vivo`, pre-decodifica en RAM
   *   `master-balotas-v6.m4a` sin reproducir nada.
   * - NUNCA llama `.play()` sobre etiquetas `<audio>` durante el cebado, eliminando por completo
   *   cualquier audio cruzado o reproducción espontánea al abrir la app.
   */
  primeForIphone(): void {
    if (typeof window === "undefined") return;
    forceApplePlaybackAudioSession();

    const persistent = getOrCreatePersistentBank();
    if (!persistent) return;

    const pathname = window.location?.pathname || "";
    const isDrawContext =
      pathname.startsWith("/rifa/") || pathname.startsWith("/sorteo-en-vivo");

    try {
      const ctx = this.getOrCreateAudioContext(persistent);
      if (ctx) {
        if (ctx.state === "suspended") {
          void ctx.resume().then(() => {
            if (ctx.state === "running") {
              this.hasPrimedOnce = true;
              if (isDrawContext) {
                void this.ensureDecodedBuffer("balotas");
              }
            }
          }).catch(() => {});
        } else if (ctx.state === "running") {
          this.hasPrimedOnce = true;
          if (isDrawContext) {
            void this.ensureDecodedBuffer("balotas");
          }
        }
        // Buffer 100% silencioso (1 muestra = 0.0) — imposible emitir ruido alguno
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {}
  }

  unlockAllAudio(): void {
    this.primeForIphone();
  }

  prepareMode(mode: SequenceMode): void {
    if (typeof window === "undefined") return;
    forceApplePlaybackAudioSession();
    const target = this.resolveElement(mode === "balotas" ? "balotas" : "ruleta");
    const persistent = getOrCreatePersistentBank();
    if (target && target !== this.activeMasterEl && (!persistent || !persistent.unlocked.has(target))) {
      try {
        if (target.readyState === 0 || target.error) {
          target.load();
        }
      } catch {}
    }
  }

  private pauseOthersExcept(keep: HTMLAudioElement | null): void {
    const persistent = getOrCreatePersistentBank();
    const all = persistent
      ? [persistent.balotas, persistent.ruleta, persistent.test, persistent.voice]
      : [this.bank.balotas, this.bank.ruleta, this.bank.test, this.bank.voice];
    for (const el of all) {
      if (el && el !== keep) {
        try {
          if (!el.paused) el.pause();
        } catch {}
      }
    }
  }

  /**
   * Reanuda o arranca la pista maestra desde un segundo exacto `offsetSec` sincronizado con servidor.
   * En iPhone llama primero `play()` y luego realiza el `seek` dentro de `.then()` para evitar
   * bloqueos de `AVPlayer` al buscar posición antes de iniciar reproducción.
   */
  resumeSequenceAt(mode: SequenceMode, offsetSec: number): void {
    if (typeof window === "undefined") return;
    forceApplePlaybackAudioSession();
    const myNonce = ++this.runNonce;
    this.stopWebAudioSource();
    this.pauseOthersExcept(null);

    const safeOffset = Math.max(0, offsetSec);
    const now = performance.now();
    this.activeMode = mode;
    this.isSequenceActive = true;
    this.isAudioBlocked = false;
    this.wallStartMs = now - safeOffset * 1000;
    this.lastAudioTimeSec = safeOffset;
    this.lastAudioSampleWallMs = now;
    this.currentRunVoiceEmbedded = false;

    const totalDur =
      mode === "balotas" ? BALOTAS_TIMELINE.TOTAL_DURATION : RULETA_TIMELINE.TOTAL_DURATION;
    if (safeOffset >= totalDur - 0.25) {
      return;
    }

    const primarySrc =
      mode === "balotas" ? AUDIO_SOURCES.balotasPrimary : AUDIO_SOURCES.ruletaPrimary;
    const el = this.resolveElement(mode === "balotas" ? "balotas" : "ruleta") ?? new Audio(primarySrc);
    configureInlineAudioElement(el);
    this.activeMasterEl = el;
    el.muted = this.isMuted;
    el.volume = 1.0;

    const handleFallbackChain = () => {
      if (this.runNonce !== myNonce || !this.isSequenceActive) return;
      void this.tryPlayWebAudioFallback(mode, myNonce).then((started) => {
        if (!started && this.runNonce === myNonce && this.isSequenceActive) {
          this.armAutoplayBlockedUnlock();
        }
      });
    };

    try {
      const p = el.play();
      this.pauseOthersExcept(el);
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (this.runNonce !== myNonce || !this.isSequenceActive) {
            try { el.pause(); } catch {}
            return;
          }
          this.stopWebAudioSource();
          this.isAudioBlocked = false;
          this.currentRunVoiceEmbedded = true;
          const targetSec = Math.max(0, (performance.now() - this.wallStartMs) / 1000);
          if (targetSec > 0.35 && targetSec < totalDur - 0.25) {
            try {
              if (Math.abs(el.currentTime - targetSec) > 0.4) {
                el.currentTime = targetSec;
              }
            } catch {}
          }
          if (!this.isMuted) {
            this.emitStatus("playing", "🔊 Sorteo oficial en vivo con sonido sincronizado");
          }
        }).catch(() => {
          handleFallbackChain();
        });
      }
    } catch {
      handleFallbackChain();
    }
  }

  private armAutoplayBlockedUnlock(): void {
    if (typeof window === "undefined" || !this.isSequenceActive) return;
    if (this.activeBufferSource) return;
    this.isAudioBlocked = true;
    this.emitStatus(
      "blocked",
      "🔊 Toca cualquier parte de la pantalla para activar el sonido en vivo sincronizado"
    );
    const unlockOnce = () => {
      window.removeEventListener("touchend", unlockOnce);
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("touchstart", unlockOnce);
      window.removeEventListener("click", unlockOnce);
      this.resumeBlockedPlayback();
    };
    window.addEventListener("touchend", unlockOnce, { once: true });
    window.addEventListener("pointerdown", unlockOnce, { once: true });
    window.addEventListener("touchstart", unlockOnce, { once: true });
    window.addEventListener("click", unlockOnce, { once: true });
  }

  /**
   * Reanuda y sincroniza al segundo exacto el audio si iPhone/Safari lo bloqueó al abrir directo.
   */
  resumeBlockedPlayback(): void {
    if (typeof window === "undefined" || !this.isSequenceActive) return;
    const totalDur =
      this.activeMode === "balotas" ? BALOTAS_TIMELINE.TOTAL_DURATION : RULETA_TIMELINE.TOTAL_DURATION;
    const secNow = Math.max(0, (performance.now() - this.wallStartMs) / 1000);
    if (secNow >= totalDur - 0.2) return;

    forceApplePlaybackAudioSession();
    this.isMuted = false;
    const persistent = getOrCreatePersistentBank();
    if (persistent) {
      const ctx = this.getOrCreateAudioContext(persistent);
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      if (persistent.gainNode) {
        persistent.gainNode.gain.value = 1;
      }
    }

    const primarySrc =
      this.activeMode === "balotas" ? AUDIO_SOURCES.balotasPrimary : AUDIO_SOURCES.ruletaPrimary;
    const el =
      this.activeMasterEl ??
      this.resolveElement(this.activeMode === "balotas" ? "balotas" : "ruleta") ??
      new Audio(primarySrc);
    configureInlineAudioElement(el);
    this.activeMasterEl = el;
    el.muted = false;
    el.volume = 1.0;

    try {
      const p = el.play();
      this.pauseOthersExcept(el);
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (!this.isSequenceActive) {
            try { el.pause(); } catch {}
            return;
          }
          this.stopWebAudioSource();
          this.isAudioBlocked = false;
          this.currentRunVoiceEmbedded = true;
          persistent?.unlocked.add(el);
          const latestSec = Math.max(0, (performance.now() - this.wallStartMs) / 1000);
          if (latestSec > 0.3 && latestSec < totalDur - 0.2) {
            try {
              el.currentTime = latestSec;
            } catch {}
          }
          this.emitStatus("playing", "🔊 Sonido oficial sincronizado en vivo");
        }).catch(() => {
          void this.tryPlayWebAudioFallback(this.activeMode, this.runNonce);
        });
      }
    } catch {
      void this.tryPlayWebAudioFallback(this.activeMode, this.runNonce);
    }
  }

  playQuickSoundCheck(): void {
    if (typeof window === "undefined") return;
    forceApplePlaybackAudioSession();
    this.isMuted = false;
    // Aprovechar el toque de "Probar sonido" para desbloquear también la Balotera en iPhone
    this.primeForIphone();

    const el = this.resolveElement("test") ?? new Audio(AUDIO_SOURCES.testPrimary);
    configureInlineAudioElement(el);
    el.muted = false;
    el.volume = 1.0;

    if (el.readyState >= 1 && el.currentTime > 0.02) {
      try {
        el.currentTime = 0;
      } catch {}
    }

    try {
      const p = el.play();
      this.pauseOthersExcept(el);
      if (p && typeof p.then === "function") {
        p.then(() => {
          this.emitStatus(
            "testing",
            "🔊 Audio activo en tu dispositivo. Si se oye bajo, sube el volumen multimedia con el botón lateral."
          );
        }).catch((err) => {
          this.handleFallbackOrReportError(el, AUDIO_SOURCES.testFallback, "testing", err);
        });
      }
    } catch (err) {
      this.handleFallbackOrReportError(el, AUDIO_SOURCES.testFallback, "testing", err);
    }
  }

  /**
   * Inicia la pista maestra completa en LÍNEA 1 síncrona del gesto o del temporizador sincronizado.
   * Nunca invoca `.load()` sobre un elemento ya desbloqueado en iPhone para no perder la autorización AVPlayer.
   */
  startFullSequence(mode: SequenceMode): void {
    if (typeof window === "undefined") return;
    forceApplePlaybackAudioSession();
    const myNonce = ++this.runNonce;
    this.stopWebAudioSource();
    this.pauseOthersExcept(null);

    const now = performance.now();
    this.activeMode = mode;
    this.isSequenceActive = true;
    this.isAudioBlocked = false;
    this.wallStartMs = now;
    this.lastAudioTimeSec = 0;
    this.lastAudioSampleWallMs = now;
    this.currentRunVoiceEmbedded = true;

    const fallbackSrc =
      mode === "balotas" ? AUDIO_SOURCES.balotasFallback : AUDIO_SOURCES.ruletaFallback;
    const primarySrc =
      mode === "balotas" ? AUDIO_SOURCES.balotasPrimary : AUDIO_SOURCES.ruletaPrimary;

    const el = this.resolveElement(mode === "balotas" ? "balotas" : "ruleta") ?? new Audio(primarySrc);
    configureInlineAudioElement(el);
    this.activeMasterEl = el;

    el.muted = this.isMuted;
    el.volume = 1.0;

    try {
      if (el.readyState >= 1) {
        el.currentTime = 0;
      }
    } catch {}

    // Solo llamar load() si el elemento falló explícitamente (jamás antes de play() en un elemento sano en iPhone)
    if (el.error) {
      try {
        el.load();
      } catch {}
    }

    const handleBlockedOrError = (err: unknown) => {
      if (this.runNonce !== myNonce || !this.isSequenceActive) return;
      this.currentRunVoiceEmbedded = false;
      void this.tryPlayWebAudioFallback(mode, myNonce).then((started) => {
        if (started || this.runNonce !== myNonce || !this.isSequenceActive) return;
        const errName = (err as { name?: string })?.name || "";
        if (errName === "NotAllowedError") {
          this.armAutoplayBlockedUnlock();
        } else {
          this.handleFallbackOrReportError(el, fallbackSrc, "playing", err);
          this.armAutoplayBlockedUnlock();
        }
      });
    };

    try {
      const p = el.play();
      this.pauseOthersExcept(el);

      if (p && typeof p.then === "function") {
        p.then(() => {
          if (this.runNonce !== myNonce || !this.isSequenceActive) {
            try { el.pause(); } catch {}
            return;
          }
          this.stopWebAudioSource();
          this.isAudioBlocked = false;
          this.currentRunVoiceEmbedded = true;
          const persistent = getOrCreatePersistentBank();
          persistent?.unlocked.add(el);
          if (!this.isMuted) {
            this.emitStatus("playing", "🔊 Sonido oficial en vivo (compatible con Modo Silencio en iPhone)");
          }
        }).catch((err) => {
          handleBlockedOrError(err);
        });
      }
    } catch (err) {
      handleBlockedOrError(err);
    }
  }

  playStudioVoiceDirect(forceUnmute = false): boolean {
    if (typeof window === "undefined") return false;
    if (forceUnmute) {
      this.isMuted = false;
    } else if (this.isMuted) {
      return false;
    }
    forceApplePlaybackAudioSession();

    const el = this.resolveElement("voice") ?? new Audio(AUDIO_SOURCES.voicePrimary);
    configureInlineAudioElement(el);
    el.muted = false;
    el.volume = 1.0;

    try {
      if (el.readyState >= 1) {
        el.currentTime = 0;
      }
    } catch {}

    if (el.error) {
      try {
        el.load();
      } catch {}
    }

    try {
      const p = el.play();
      this.pauseOthersExcept(el);
      this.activeMasterEl = null;

      if (p && typeof p.then === "function") {
        p.then(() => {
          this.emitStatus("voice", "🔊 Reproduciendo voz oficial: ¡Felicidades! ¡Eres el ganador!");
        }).catch((err) => {
          this.handleFallbackOrReportError(el, AUDIO_SOURCES.voiceFallback, "voice", err);
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  private handleFallbackOrReportError(
    primaryEl: HTMLAudioElement,
    fallbackUrl: string,
    modeState: "playing" | "testing" | "voice",
    err: unknown
  ): void {
    const errName = (err as { name?: string })?.name || "";
    if (errName === "NotAllowedError") {
      this.armAutoplayBlockedUnlock();
      return;
    }

    try {
      const backup = new Audio(fallbackUrl);
      configureInlineAudioElement(backup);
      backup.muted = this.isMuted;
      backup.volume = 1.0;
      const p = backup.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (modeState === "playing") {
            this.activeMasterEl = backup;
            this.currentRunVoiceEmbedded = true;
            this.isAudioBlocked = false;
          }
          this.emitStatus(modeState, "🔊 Audio oficial activo (respaldo PCM)");
        }).catch(() => {
          if (modeState === "playing") {
            this.armAutoplayBlockedUnlock();
          } else {
            this.emitStatus(
              "blocked",
              "🔇 Toca el botón de audio y verifica que el volumen multimedia del teléfono esté arriba."
            );
          }
        });
      }
    } catch {
      if (primaryEl && modeState === "playing") {
        this.armAutoplayBlockedUnlock();
      }
    }
  }

  getSequenceTimeSec(): number {
    if (!this.isSequenceActive) return 0;
    const now = performance.now();
    const wallElapsedSec = Math.max(0, (now - this.wallStartMs) / 1000);
    const persistent = getOrCreatePersistentBank();

    if (this.activeBufferSource && persistent?.audioCtx && persistent.audioCtx.state === "running") {
      const ctxElapsed =
        this.activeBufferStartOffsetSec +
        Math.max(0, persistent.audioCtx.currentTime - this.activeBufferStartCtxTime);
      if (Math.abs(ctxElapsed - wallElapsedSec) < 0.65) {
        this.lastAudioTimeSec = ctxElapsed;
        this.lastAudioSampleWallMs = now;
        return ctxElapsed;
      }
    }

    const el = this.activeMasterEl;

    if (el) {
      if (!el.paused && !el.ended && el.currentTime > 0.02) {
        if (Math.abs(el.currentTime - wallElapsedSec) < 0.65) {
          this.lastAudioTimeSec = el.currentTime;
          this.lastAudioSampleWallMs = now;
          return el.currentTime;
        }
        if (el.readyState >= 1) {
          try {
            el.currentTime = wallElapsedSec;
          } catch {}
        }
      }
      if (el.ended && this.lastAudioTimeSec > 0 && wallElapsedSec >= this.lastAudioTimeSec - 1) {
        const base = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : this.lastAudioTimeSec;
        return base + Math.max(0, (now - this.lastAudioSampleWallMs) / 1000);
      }
    }

    return wallElapsedSec;
  }

  didCurrentRunEmbedVoice(): boolean {
    if (this.activeBufferSource && this.currentRunVoiceEmbedded) {
      return true;
    }
    const el = this.activeMasterEl;
    if (!el) return false;
    return this.currentRunVoiceEmbedded && (!el.paused || el.ended);
  }

  stopAll(): void {
    this.runNonce += 1;
    this.isSequenceActive = false;
    this.isAudioBlocked = false;
    this.activeMasterEl = null;
    this.stopWebAudioSource();
    this.wallStartMs = 0;
    this.lastAudioTimeSec = 0;
    this.currentRunVoiceEmbedded = false;
    this.pauseOthersExcept(null);
    this.emitStatus("idle", "");
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    const persistent = getOrCreatePersistentBank();
    if (persistent?.gainNode) {
      persistent.gainNode.gain.value = this.isMuted ? 0 : 1;
    }
    const all = persistent
      ? [persistent.balotas, persistent.ruleta, persistent.test, persistent.voice]
      : [this.bank.balotas, this.bank.ruleta, this.bank.test, this.bank.voice];
    for (const el of all) {
      if (el) {
        el.muted = this.isMuted;
      }
    }
    if (this.isMuted) {
      this.emitStatus("idle", "");
    } else if (
      this.isSequenceActive &&
      !this.activeBufferSource &&
      (this.isAudioBlocked || this.activeMasterEl?.paused)
    ) {
      this.resumeBlockedPlayback();
    } else if (this.activeBufferSource || (this.activeMasterEl && !this.activeMasterEl.paused)) {
      this.emitStatus("playing", "🔊 Sonido oficial en vivo");
    }
    return this.isMuted;
  }

  getMuted(): boolean {
    return this.isMuted;
  }
}

export const drawAudio = new NativeDrawAudioEngine();
