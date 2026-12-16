/** Fixed sources only: this cannot be used as an arbitrary URL proxy. */
export const videos = {
  showreel: '/media/video/wordpress-3ac827bd54aa2febfe1d422f230ff2d5463b871772e3da48da704a3a3339214d.mp4',
  // Bis 08.12.2026 über den Proxy /api/media vom alten Vercel-Prototyp geladen; seit dem Umzug zu Hetzner liegen die
  // Originale (unverändert, Faststart) im Repo, damit beide Hosts sie als statische Dateien mit Range ausliefern.
  bokkenrijders: '/media/video/bokkenrijders-v1.mp4',
  nfl: '/media/video/nfl-v1.mp4',
  ford: '/media/video/ford-v1.mp4',
  puma: '/media/video/puma-v1.mp4',
  // Indoor-Show Siemens, Hannover Messe 03/2025. Alle sechs Originale sind bereits ohne Tonspur.
  siemensIndoor: '/media/video/wordpress-37f6bb19e91c84f3b74f41ed4e3f780ac7d46fd42b53931c7cf5a993a300179b.mp4',
} as const;
type VideoKey = keyof typeof videos;

/** Kleine stumme Loops für Karten und gerahmte Landing-Heroes; Details und Encodes: docs/video-diaet.md. */
export const videoPreviews: Record<VideoKey, string> = {
  showreel: '/media/video/showreel-preview-v1.mp4',
  bokkenrijders: '/media/video/bokkenrijders-preview-v1.mp4',
  nfl: '/media/video/nfl-preview-v1.mp4',
  ford: '/media/video/ford-preview-v1.mp4',
  puma: '/media/video/puma-preview-v1.mp4',
  siemensIndoor: '/media/video/siemensIndoor-preview-v1.mp4',
};

/** 480p-Fassungen der Seitenköpfe für das Handy (Marc, 21.11.2026: „autoplay … aber halt auch 480p für geringe
 *  Datenmengen“). 854 × 480, H.264 CRF 29, gleicher Ausschnitt wie die Vorschau; Encode in docs/video-diaet.md. */
export const videoMobile: Partial<Record<VideoKey, string>> = {
  showreel: '/media/video/showreel-mobile-480-v1.mp4',
  ford: '/media/video/ford-mobile-480-v1.mp4',
  siemensIndoor: '/media/video/siemensIndoor-mobile-480-v1.mp4',
};

export interface VideoAv1Variant {
  src: string;
  contentType: string;
  width: number;
  height: number;
  bitrate: number;
  fps: number;
}

/** AV1-Partner zu den festen H.264-Loops (SVT-AV1 preset 4, tune=0, 8-Bit yuv420p, Faststart, ohne Ton).
 *  Der Browser wählt sie nur nach positiver MediaCapabilities-Prüfung (chooseVideo); H.264 bleibt Rückfallpfad. */
export const videoAv1: Readonly<Record<string, VideoAv1Variant>> = {
  '/media/video/ford-v1.mp4': {
    src: '/media/video/ford-av1-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.05M.08"',
    width: 1280,
    height: 720,
    bitrate: 984999,
    fps: 25,
  },
  '/media/video/puma-v1.mp4': {
    src: '/media/video/puma-av1-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.05M.08"',
    width: 1280,
    height: 720,
    bitrate: 905222,
    fps: 25,
  },
  '/media/video/nfl-v1.mp4': {
    src: '/media/video/nfl-av1-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.05M.08"',
    width: 1280,
    height: 720,
    bitrate: 466999,
    fps: 25,
  },
  '/media/video/bokkenrijders-v1.mp4': {
    src: '/media/video/bokkenrijders-av1-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.05M.08"',
    width: 1280,
    height: 720,
    bitrate: 578692,
    fps: 25,
  },
  '/media/video/ford-preview-v1.mp4': {
    src: '/media/video/ford-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 540,
    bitrate: 641882,
    fps: 25,
  },
  '/media/video/puma-preview-v1.mp4': {
    src: '/media/video/puma-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 540,
    bitrate: 456013,
    fps: 25,
  },
  '/media/video/nfl-preview-v1.mp4': {
    src: '/media/video/nfl-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 540,
    bitrate: 334702,
    fps: 25,
  },
  '/media/video/bokkenrijders-preview-v1.mp4': {
    src: '/media/video/bokkenrijders-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 540,
    bitrate: 395113,
    fps: 25,
  },
  '/media/video/showreel-preview-v1.mp4': {
    src: '/media/video/showreel-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 540,
    bitrate: 508640,
    fps: 25,
  },
  '/media/video/siemensIndoor-preview-v1.mp4': {
    src: '/media/video/siemensIndoor-av1-preview-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 960,
    height: 600,
    bitrate: 116313,
    fps: 25,
  },
  '/media/video/ford-mobile-480-v1.mp4': {
    src: '/media/video/ford-av1-mobile-480-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 854,
    height: 480,
    bitrate: 430614,
    fps: 25,
  },
  '/media/video/showreel-mobile-480-v1.mp4': {
    src: '/media/video/showreel-av1-mobile-480-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 854,
    height: 480,
    bitrate: 353312,
    fps: 25,
  },
  '/media/video/siemensIndoor-mobile-480-v1.mp4': {
    src: '/media/video/siemensIndoor-av1-mobile-480-v1.mp4',
    contentType: 'video/mp4; codecs="av01.0.04M.08"',
    width: 854,
    height: 480,
    bitrate: 62004,
    fps: 25,
  },
};

export function av1Variant(h264Path?: string): VideoAv1Variant | undefined {
  return h264Path && Object.hasOwn(videoAv1, h264Path) ? videoAv1[h264Path] : undefined;
}

export function av1Attr(h264Path?: string): string | undefined {
  const variant = av1Variant(h264Path);
  return variant ? JSON.stringify(variant) : undefined;
}

export function videoPath(src: string, variant: 'full' | 'preview' | 'mobile' = 'full') {
  const key = (Object.keys(videos) as VideoKey[]).find((key) => videos[key] === src);
  if (!key) throw new Error('Videoquelle ist nicht registriert.');
  if (variant === 'preview') return videoPreviews[key];
  if (variant === 'mobile') return videoMobile[key] ?? videoPreviews[key];
  // Alle Originale liegen lokal (Hetzner-Umzug 08.12.2026). functions/api/media.ts leitet alte Links auf
  // /api/media?asset=… nur noch per 308 hierher um. Keine erfundenen WebM-Aliase auf eine MP4-Quelle.
  return videos[key];
}
