import { describe, it, expect } from 'vitest';
import { migrateConfig, recommendedBitrate, DEFAULT_CONFIG } from '../utils/videoConfig';

describe('migrateConfig', () => {
  it('remplace l’ancien défaut 1080p60 enregistré en v1 par 720p30', () => {
    const c = migrateConfig({ deviceId: 'cam', width: 1920, height: 1080, frameRate: 60, videoBitrate: 8000 });
    expect(c).toMatchObject({ deviceId: 'cam', width: 1280, height: 720, frameRate: 30, videoBitrate: 4000, configVersion: 2 });
  });

  it('garde un réglage v1 choisi par l’utilisateur', () => {
    const c = migrateConfig({ width: 1920, height: 1080, frameRate: 30, videoBitrate: 8000 });
    expect(c).toMatchObject({ width: 1920, frameRate: 30, configVersion: 2 });
  });

  it('ne retouche plus 1080p60 une fois en v2', () => {
    const c = migrateConfig({ width: 1920, height: 1080, frameRate: 60, videoBitrate: 8000, configVersion: 2 });
    expect(c).toMatchObject({ width: 1920, frameRate: 60 });
  });

  it('défaut cohérent avec le débit conseillé', () => {
    expect(recommendedBitrate(DEFAULT_CONFIG.width, DEFAULT_CONFIG.height, DEFAULT_CONFIG.frameRate)).toBe(DEFAULT_CONFIG.videoBitrate);
  });
});

describe('recommendedBitrate', () => {
  it('augmente avec la résolution et les fps, borné', () => {
    expect(recommendedBitrate(854, 480, 30)).toBe(2000);
    expect(recommendedBitrate(1920, 1080, 30)).toBe(9500);
    expect(recommendedBitrate(1920, 1080, 60)).toBe(18500);
    expect(recommendedBitrate(100, 100, 1)).toBe(500);
  });
});
