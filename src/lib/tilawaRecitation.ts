import type {
  CheckerEvent,
  EngineEvent,
  ErrorClass,
  LoadProgress,
  Microphone,
  Tilawa,
  TilawaModelInfo,
  TilawaSession,
  TrackerState,
  WordRef,
} from '@tilawa/core';
import type { PreparedMicrophone } from '@tilawa/core/web';
import { isNativePlatform } from './native';

export type TilawaTierPreference = 'auto' | 'full' | 'lite';

export interface TilawaCacheSummary {
  supported: boolean;
  cachedKeys: string[];
  hasModel: boolean;
  hasReference: boolean;
  totalBytes: number;
}

export interface RecitationMistake {
  id: string;
  errorClass: ErrorClass;
  state: CheckerEvent['state'];
  location: WordRef;
  expected?: string;
  observed?: string;
  confidence: number;
  timeMs: number;
}

export interface WordToken {
  /** 1-based word index aligned with Tilawa's `WordRef.word`. */
  index: number;
  /** Original Uthmani word text (may include trailing waqf sign). */
  text: string;
}

const TILAWA_CACHE_NAME = 'tilawa-models';

/** Standalone Quranic pause/rub/sajdah marks that are not spoken words in Tilawa's reference. */
const STANDALONE_WAQF_RE = /^[\u06D6-\u06ED\u06DD\u06DE\u06E9]+$/;

/**
 * Split Uthmani ayah text into 1-based spoken word tokens aligned with Tilawa's `WordRef.word`.
 * Standalone waqf pause symbols (e.g. ۖ ۗ ۚ ۞ ۩) are attached to the preceding word rather than
 * shifting subsequent 1-based word indices.
 */
export function splitAyahWords(textUthmani: string): WordToken[] {
  const raw = textUthmani.trim().split(/\s+/).filter(Boolean);
  const tokens: WordToken[] = [];
  for (const part of raw) {
    if (STANDALONE_WAQF_RE.test(part)) {
      if (tokens.length > 0) {
        tokens[tokens.length - 1] = {
          ...tokens[tokens.length - 1],
          text: `${tokens[tokens.length - 1].text} ${part}`,
        };
      }
      continue;
    }
    tokens.push({ index: tokens.length + 1, text: part });
  }
  return tokens;
}

/** Compare two Quran word references chronologically (`< 0`, `0`, or `> 0`). */
export function compareWordRef(a: WordRef, b: WordRef): number {
  if (a.surah !== b.surah) return a.surah - b.surah;
  if (a.ayah !== b.ayah) return a.ayah - b.ayah;
  return a.word - b.word;
}

export function isSameWord(a: WordRef | null | undefined, b: WordRef | null | undefined): boolean {
  if (!a || !b) return false;
  return a.surah === b.surah && a.ayah === b.ayah && a.word === b.word;
}

export function isWordBeforeOrEqual(word: WordRef, cursor: WordRef | null | undefined): boolean {
  if (!cursor) return false;
  return compareWordRef(word, cursor) <= 0;
}

/**
 * Upsert a Tilawa `CheckerEvent` by `id` so transitions (`suspected` -> `confirmed` / `resolved` / `uncertain`)
 * update in place while preserving chronological order.
 */
export function mergeCheckerEvent(list: RecitationMistake[], ev: CheckerEvent): RecitationMistake[] {
  const nextItem: RecitationMistake = {
    id: ev.id,
    errorClass: ev.errorClass,
    state: ev.state,
    location: ev.location,
    expected: ev.expected,
    observed: ev.observed,
    confidence: ev.confidence,
    timeMs: ev.timeMs,
  };
  const idx = list.findIndex((m) => m.id === ev.id);
  if (idx === -1) return [...list, nextItem];
  const copy = list.slice();
  copy[idx] = nextItem;
  return copy;
}

const ERROR_LABELS: Record<'wrong_word' | 'omitted_word' | 'added_word' | 'skipped_passage' | 'pronunciation', string> = {
  wrong_word: 'كلمة خاطئة',
  omitted_word: 'كلمة محذوفة',
  added_word: 'كلمة زائدة',
  skipped_passage: 'تجاوز مقطع',
  pronunciation: 'ملاحظة نطق',
};

export function formatTilawaErrorClass(errorClass: ErrorClass): string {
  if (
    errorClass === 'wrong_word' ||
    errorClass === 'omitted_word' ||
    errorClass === 'added_word' ||
    errorClass === 'skipped_passage'
  ) {
    return ERROR_LABELS[errorClass];
  }
  return ERROR_LABELS.pronunciation;
}

const TRACKER_LABELS: Record<TrackerState, string> = {
  acquiring: 'يستمع لتحديد موضعك…',
  locked: 'يتابعك كلمة بكلمة',
  ambiguous: 'آية متشابهة — واصل القراءة',
  lost: 'فُقد الموضع — واصل التلاوة',
};

export function formatTrackerState(state: TrackerState): string {
  return TRACKER_LABELS[state] ?? TRACKER_LABELS.acquiring;
}

export function formatTilawaFailure(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err ?? '');
  const reason = (err as { reason?: string } | null)?.reason;

  if (name === 'AbortError') {
    return 'تم إلغاء التنزيل.';
  }
  if (name === 'MicrophoneError' || reason === 'denied' || reason === 'unavailable' || reason === 'insecure-context') {
    if (reason === 'denied') {
      return `يرجى السماح بصلاحية الميكروفون من ${isNativePlatform() ? 'إعدادات التطبيق' : 'إعدادات المتصفح'} لبدء التلاوة المباشرة.`;
    }
    if (reason === 'insecure-context') {
      return 'التتبع الصوتي المباشر يتطلب اتصالاً آمناً (HTTPS أو localhost).';
    }
    return 'تعذر الوصول إلى الميكروفون على هذا الجهاز.';
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'لا يوجد اتصال بالإنترنت. نزّل النموذج مرة واحدة ثم سيعمل دون إنترنت بنسبة 100%.';
  }

  if (name === 'ModelIntegrityError') {
    return 'فشل التحقق من سلامة النموذج. يرجى إعادة المحاولة.';
  }

  if (isTilawaNetworkError(err)) {
    return `فشل التنزيل. تحقق من الاتصال ثم أعد المحاولة. (${message})`;
  }

  return message || 'تعذر بدء التتبع الصوتي المباشر.';
}

/** Inspect Cache API storage used by `@tilawa/core/web` (`tilawa-models`). */
export async function inspectTilawaCache(): Promise<TilawaCacheSummary> {
  if (typeof caches === 'undefined') {
    return { supported: false, cachedKeys: [], hasModel: false, hasReference: false, totalBytes: 0 };
  }
  try {
    const cache = await caches.open(TILAWA_CACHE_NAME);
    const reqs = await cache.keys();
    const cachedKeys: string[] = [];
    let totalBytes = 0;
    for (const req of reqs) {
      const pathname = new URL(req.url).pathname.slice(1);
      cachedKeys.push(pathname);
      const res = await cache.match(req);
      const len = Number(res?.headers.get('content-length') || 0);
      if (Number.isFinite(len) && len > 0) totalBytes += len;
    }
    const hasModel = cachedKeys.some((k) => k.includes('spliced-clean'));
    const hasReference = cachedKeys.some((k) => k.includes('ref-'));
    return { supported: true, cachedKeys, hasModel, hasReference, totalBytes };
  } catch {
    return { supported: false, cachedKeys: [], hasModel: false, hasReference: false, totalBytes: 0 };
  }
}

export async function clearTilawaCache(): Promise<void> {
  await disposeTilawaEngine();
  if (typeof caches !== 'undefined') {
    await caches.delete(TILAWA_CACHE_NAME).catch(() => {});
  }
}

const TILAWA_ORIGIN_BASE = 'https://tilawa.dev/v1/';

/**
 * Where to download the model and reference from, best first. Some networks time out reaching
 * tilawa.dev, so our own domain relays it (see the `/tilawa` rewrite in vercel.json & vite.config.ts);
 * the direct address stays as the fallback. The Android app has no such relay and goes direct.
 */
export function tilawaAssetBases(origin: string): string[] {
  return isNativePlatform() ? [TILAWA_ORIGIN_BASE] : [`${origin}/tilawa/`, TILAWA_ORIGIN_BASE];
}

const NETWORK_FAILURE_RE =
  /failed to fetch|load failed|networkerror|network (error|request failed|connection was lost)|dynamically imported module|importing a module script failed|truncated|\b(404|408|429|5\d\d) fetching/i;

export function isTilawaNetworkError(err: unknown): boolean {
  if (err instanceof Error && err.name === 'AbortError') return false;
  const message = err instanceof Error ? err.message : String(err ?? '');
  return NETWORK_FAILURE_RE.test(message);
}

const RETRY_DELAYS_MS = [1_000, 3_000];

export async function withNetworkRetry<T>(
  load: () => Promise<T>,
  signal?: AbortSignal,
  delays: readonly number[] = RETRY_DELAYS_MS,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await load();
    } catch (err) {
      if (attempt >= delays.length || signal?.aborted || !isTilawaNetworkError(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      if (signal?.aborted) throw err;
    }
  }
}

// Singleton ONNX engine cached across takes so switching surahs / restarting is instant.
let cachedEngine: Tilawa | null = null;
let cachedTier: TilawaTierPreference | null = null;
let tilawaWebPromise: Promise<typeof import('@tilawa/core/web')> | null = null;

/** Lazy-load `@tilawa/core/web` only when live voice reading is activated. */
export function loadTilawaWebModule(): Promise<typeof import('@tilawa/core/web')> {
  if (!tilawaWebPromise) {
    tilawaWebPromise = import('@tilawa/core/web').catch((err) => {
      tilawaWebPromise = null;
      throw err;
    });
  }
  return tilawaWebPromise;
}

/**
 * Synchronously acquire AudioContext + MediaStream inside a user tap/click handler so iOS Safari
 * allows live audio capture after async model initialization.
 */
export function prepareTilawaMicSync(
  webMod: typeof import('@tilawa/core/web') | null,
): PreparedMicrophone | undefined {
  if (!webMod) return undefined;
  try {
    return webMod.prepareMicrophone();
  } catch {
    return undefined;
  }
}

export async function getOrCreateTilawaEngine(options: {
  tier: TilawaTierPreference;
  onProgress?: (p: LoadProgress) => void;
  signal?: AbortSignal;
}): Promise<Tilawa> {
  if (cachedEngine && cachedTier === options.tier) {
    return cachedEngine;
  }
  if (cachedEngine && cachedTier !== options.tier) {
    await cachedEngine.dispose().catch(() => {});
    cachedEngine = null;
    cachedTier = null;
  }
  const bases = tilawaAssetBases(window.location.origin);
  let attempt = 0;
  const engine = await withNetworkRetry(async () => {
    const assetBase = bases[attempt++ % bases.length];
    const webMod = await loadTilawaWebModule();
    // Ship ONNX runtime wasm locally so only model + reference come from the network.
    const { default: wasm } = await import('onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url');
    return webMod.createTilawa({
      tier: options.tier,
      assetBase,
      onProgress: options.onProgress,
      signal: options.signal,
      wasmPaths: { wasm: new URL(wasm, window.location.href).href },
    } as unknown as Parameters<typeof webMod.createTilawa>[0]);
  }, options.signal);
  cachedEngine = engine;
  cachedTier = options.tier;
  return engine;
}

export async function disposeTilawaEngine(): Promise<void> {
  if (cachedEngine) {
    const ref = cachedEngine;
    cachedEngine = null;
    cachedTier = null;
    await ref.dispose().catch(() => {});
  }
}

export type {
  EngineEvent,
  LoadProgress,
  Microphone,
  PreparedMicrophone,
  Tilawa,
  TilawaModelInfo,
  TilawaSession,
  TrackerState,
  WordRef,
};
