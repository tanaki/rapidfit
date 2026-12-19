import type { VideoConfig } from '../types';

export const CONFIG_KEY = 'rapidfit:config';
export const CONFIG_VERSION = 2;

// 720p30 : mode que toutes les sources (webcam, iPhone, Camo, cartes d'acquisition) fournissent.
export const DEFAULT_CONFIG: VideoConfig = {
  deviceId: '',
  width: 1280, height: 720,
  frameRate: 30,
  videoBitrate: 4000,
  audioBitrate: 128,
  audioEnabled: false,
  configVersion: CONFIG_VERSION,
};

/** Débit conseillé (kbps) : ~0,15 bit/pixel/image, arrondi à 500. */
export function recommendedBitrate(width: number, height: number, frameRate: number): number {
  const kbps = (width * height * frameRate * 0.15) / 1000;
  return Math.min(50000, Math.max(500, Math.round(kbps / 500) * 500));
}

/** v1 enregistrait le défaut 1080p60 dès le 1er lancement : on le remplace par le
 *  nouveau défaut, sans toucher un réglage choisi par l'utilisateur. */
export function migrateConfig(raw: Partial<VideoConfig>): VideoConfig {
  const c = { ...DEFAULT_CONFIG, ...raw };
  const isOldDefault = c.width === 1920 && c.height === 1080 && c.frameRate === 60 && c.videoBitrate === 8000;
  if ((raw.configVersion ?? 1) < 2 && isOldDefault) {
    c.width = DEFAULT_CONFIG.width;
    c.height = DEFAULT_CONFIG.height;
    c.frameRate = DEFAULT_CONFIG.frameRate;
    c.videoBitrate = DEFAULT_CONFIG.videoBitrate;
  }
  return { ...c, configVersion: CONFIG_VERSION };
}

export function loadConfig(): VideoConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return migrateConfig(JSON.parse(raw));
  } catch { /* ignore */ }
  return DEFAULT_CONFIG;
}
