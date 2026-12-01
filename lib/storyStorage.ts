'use client';

export interface StoryTextPosition {
  x: number; // Porcentaje horizontal 5..95
  y: number; // Porcentaje vertical 8..92
}

export interface StoredStory {
  id: string;
  merchant: string;
  shortName: string;
  icon: string;
  avatar: string;
  storyImage: string;
  mediaType?: 'image' | 'video';
  videoUrl?: string;
  headline: string;
  caption: string;
  badgeText?: string;
  timeAgo: string;
  ctaText: string;
  // Colores independientes de todos los textos
  textColor?: string;
  headlineColor?: string;
  captionColor?: string;
  badgeColor?: string;
  ctaTextColor?: string;
  ctaBgColor?: string;
  textBgColor?: string;
  // Posiciones libres estilo Instagram (% de la imagen)
  headlinePos?: StoryTextPosition;
  captionPos?: StoryTextPosition;
  badgePos?: StoryTextPosition;
  textScale?: number;
  // Control de vigencia de 24 horas
  createdAt?: number;
  expiresAt?: number;
  isUserCreated?: boolean;
}

const DB_NAME = 'elganador_stories_idb';
const DB_VERSION = 1;
const STORE_NAME = 'stories';
const LS_KEY = 'elganador_custom_stories';
const STORY_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas exactas

function openStoriesDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function isStoryStillValid(story: StoredStory, now: number): boolean {
  if (!story || !story.id) return false;
  // Evitar URLs blob: efímeras que mueren al recargar
  const media = story.videoUrl || story.storyImage || '';
  if (media.startsWith('blob:')) return false;

  const created = typeof story.createdAt === 'number' && story.createdAt > 0 ? story.createdAt : now;
  const expires = typeof story.expiresAt === 'number' && story.expiresAt > 0 ? story.expiresAt : created + STORY_TTL_MS;
  return now < expires;
}

function readLocalStorageStories(): StoredStory[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function trySyncToLocalStorage(stories: StoredStory[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Solo guardar en localStorage historias ligeras (sin videos pesados) para no exceder la cuota de 5MB
    const lightStories = stories.filter((s) => {
      if (s.mediaType === 'video' || (s.videoUrl && s.videoUrl.length > 500_000)) return false;
      const approxLen = (s.storyImage?.length || 0) + (s.avatar?.length || 0);
      return approxLen < 1_500_000;
    });
    window.localStorage.setItem(LS_KEY, JSON.stringify(lightStories));
  } catch {
    // Si localStorage está lleno, IndexedDB sigue siendo la fuente persistente principal
  }
}

export async function loadCustomStories(): Promise<StoredStory[]> {
  const now = Date.now();
  const byId = new Map<string, StoredStory>();

  // 1. Cargar desde IndexedDB (soporta cientos de MB en móvil y escritorio)
  const db = await openStoriesDb();
  if (db) {
    try {
      const idbStories = await new Promise<StoredStory[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as StoredStory[]) : []);
        req.onerror = () => resolve([]);
      });

      const expiredIds: string[] = [];
      for (const s of idbStories) {
        if (isStoryStillValid(s, now)) {
          byId.set(s.id, s);
        } else if (s?.id) {
          expiredIds.push(s.id);
        }
      }

      // Purgar únicamente las historias que realmente superaron las 24 horas
      if (expiredIds.length > 0) {
        try {
          const delTx = db.transaction(STORE_NAME, 'readwrite');
          const delStore = delTx.objectStore(STORE_NAME);
          for (const id of expiredIds) delStore.delete(id);
        } catch {
          // Ignorar error de limpieza
        }
      }
    } catch {
      // Continuar con respaldo de localStorage
    }
  }

  // 2. Fusionar/rescatar historias válidas desde localStorage (compatibilidad retroactiva)
  const lsStories = readLocalStorageStories();
  let migratedToIdb = false;
  for (const s of lsStories) {
    if (isStoryStillValid(s, now) && !byId.has(s.id)) {
      byId.set(s.id, s);
      migratedToIdb = true;
    }
  }

  // 3. Sincronizar historias multiusuario desde el servidor (/api/stories)
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/stories', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { stories?: StoredStory[] };
        if (Array.isArray(data.stories)) {
          for (const remote of data.stories) {
            if (isStoryStillValid(remote, now) && !byId.has(remote.id)) {
              byId.set(remote.id, remote);
            }
          }
        }
      }
    } catch {
      // Modo offline o fallo de red: mantener intactas las historias de IndexedDB
    }
  }

  const validSorted = Array.from(byId.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );

  // Si rescatamos historias de localStorage, respaldarlas también en IndexedDB
  if (migratedToIdb && db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const s of validSorted) store.put(s);
    } catch {
      // Ignorar
    }
  }

  return validSorted;
}

export async function saveCustomStory(story: StoredStory): Promise<StoredStory[]> {
  const now = Date.now();
  const normalized: StoredStory = {
    ...story,
    createdAt: story.createdAt || now,
    expiresAt: story.expiresAt || now + STORY_TTL_MS,
    isUserCreated: true,
  };

  // 1. Guardar en IndexedDB (fuente principal persistente sin límite de 5MB)
  const db = await openStoriesDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(normalized);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  // 2. Sincronizar en la nube (/api/stories) para visibilidad multiusuario
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const mediaLen = (normalized.storyImage?.length || 0) + (normalized.avatar?.length || 0);
    if (mediaLen < 4_200_000) {
      fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      }).catch(() => {});
    }
  }

  // 3. Cargar lista actualizada y sincronizar copia ligera en localStorage
  const all = await loadCustomStories();
  const hasNew = all.some((s) => s.id === normalized.id);
  const finalList = hasNew ? all : [normalized, ...all];
  trySyncToLocalStorage(finalList);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('elganador_stories_updated'));
  }

  return finalList;
}

export async function deleteCustomStory(storyId: string): Promise<StoredStory[]> {
  const db = await openStoriesDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(storyId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const ls = readLocalStorageStories().filter((s) => s.id !== storyId);
  trySyncToLocalStorage(ls);

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    await fetch(`/api/stories?id=${encodeURIComponent(storyId)}`, {
      method: 'DELETE',
    }).catch(() => {});
  }

  const remaining = await loadCustomStories();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('elganador_stories_updated'));
  }
  return remaining;
}

export interface PreparedStoryMedia {
  mediaUrl: string;
  avatarUrl: string;
  isVideo: boolean;
}

/**
 * Comprime imágenes de cámara/galería en alta definición vertical (máx 1080px, ~150KB)
 * y genera una miniatura ligera de avatar (160x160, ~6KB) para que jamás falle el guardado.
 */
export function prepareStoryMedia(file: File): Promise<PreparedStoryMedia> {
  const isVideo = file.type.startsWith('video/');

  if (isVideo) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) {
          reject(new Error('No se pudo leer el video seleccionado.'));
          return;
        }
        // Intentar capturar primer fotograma como avatar miniatura ligero
        try {
          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.preload = 'metadata';
          video.src = dataUrl;

          let settled = false;
          const finish = (thumb: string) => {
            if (settled) return;
            settled = true;
            resolve({ mediaUrl: dataUrl, avatarUrl: thumb, isVideo: true });
          };

          const fallbackTimeout = setTimeout(() => finish('/el-ganador-logo-pure.png'), 2500);

          video.onloadeddata = () => {
            try {
              video.currentTime = Math.min(0.2, video.duration || 0);
            } catch {
              clearTimeout(fallbackTimeout);
              finish('/el-ganador-logo-pure.png');
            }
          };
          video.onseeked = () => {
            clearTimeout(fallbackTimeout);
            try {
              const canvas = document.createElement('canvas');
              canvas.width = 160;
              canvas.height = 160;
              const ctx = canvas.getContext('2d');
              if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
                const size = Math.min(video.videoWidth, video.videoHeight);
                const sx = (video.videoWidth - size) / 2;
                const sy = (video.videoHeight - size) / 2;
                ctx.drawImage(video, sx, sy, size, size, 0, 0, 160, 160);
                finish(canvas.toDataURL('image/jpeg', 0.78));
                return;
              }
            } catch {
              // Usar logo fallback
            }
            finish('/el-ganador-logo-pure.png');
          };
          video.onerror = () => {
            clearTimeout(fallbackTimeout);
            finish('/el-ganador-logo-pure.png');
          };
        } catch {
          resolve({ mediaUrl: dataUrl, avatarUrl: '/el-ganador-logo-pure.png', isVideo: true });
        }
      };
      reader.onerror = () => reject(new Error('No se pudo leer el video.'));
      reader.readAsDataURL(file);
    });
  }

  // Imagen: comprimir a Full HD optimizado + miniatura de avatar
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('No se pudo leer la imagen.'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          // 1. Imagen principal optimizada (máx 1080px lado mayor)
          const maxDim = 1080;
          let targetW = img.naturalWidth || img.width;
          let targetH = img.naturalHeight || img.height;
          if (targetW > maxDim || targetH > maxDim) {
            const ratio = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.max(1, Math.round(targetW * ratio));
            targetH = Math.max(1, Math.round(targetH * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          let compressedUrl = rawDataUrl;
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
          }

          // 2. Avatar circular compacto (160x160)
          const avCanvas = document.createElement('canvas');
          avCanvas.width = 160;
          avCanvas.height = 160;
          const avCtx = avCanvas.getContext('2d');
          let avatarUrl = compressedUrl;
          if (avCtx && img.naturalWidth > 0 && img.naturalHeight > 0) {
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            const sx = (img.naturalWidth - side) / 2;
            const sy = (img.naturalHeight - side) / 2;
            avCtx.drawImage(img, sx, sy, side, side, 0, 0, 160, 160);
            avatarUrl = avCanvas.toDataURL('image/jpeg', 0.78);
          }

          resolve({ mediaUrl: compressedUrl, avatarUrl, isVideo: false });
        } catch {
          resolve({ mediaUrl: rawDataUrl, avatarUrl: rawDataUrl, isVideo: false });
        }
      };
      img.onerror = () => {
        resolve({ mediaUrl: rawDataUrl, avatarUrl: rawDataUrl, isVideo: false });
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('No se pudo cargar la fotografía.'));
    reader.readAsDataURL(file);
  });
}
