import type { Layer, Recording, Discipline } from '../types';
import { REFERENCE_ROWS, measuredCotes, formatRange } from '../data/referenceAngles';
import { composeFrame } from './captureFrame';
import i18n from '../i18n';

/** Calques liés à une cote et redessinables (vidéo + moment + taille de référence), par nom de vidéo. */
export function coteLayersByVideo(layers: Layer[]): Map<string, Layer[]> {
  const out = new Map<string, Layer[]>();
  for (const l of layers) {
    if (!l.coteKey || l.cueTime === undefined || !l.refSize || !l.sourceKey?.startsWith('rec:')) continue;
    const name = l.sourceKey.slice(4);
    out.set(name, [...(out.get(name) ?? []), l]);
  }
  return out;
}

export interface CoteMoment { t: number; layers: Layer[] }

const guideIndex = (l: Layer) => REFERENCE_ROWS.findIndex(r => r.key === l.coteKey);

/** Regroupe les calques mesurés sur la même frame (1 capture par moment), dans l'ordre du guide
 *  (le pied en bas du pédalier — extension du genou — en premier). */
export function coteMoments(layers: Layer[]): CoteMoment[] {
  const byT = new Map<number, Layer[]>();
  for (const l of layers) {
    const t = Math.round(l.cueTime! * 100) / 100;
    byT.set(t, [...(byT.get(t) ?? []), l]);
  }
  return [...byT].map(([t, ls]) => ({ t, layers: ls }))
    .sort((a, b) => Math.min(...a.layers.map(guideIndex)) - Math.min(...b.layers.map(guideIndex)));
}

/** Largeur max des captures auto : petites pour garder un PDF léger. */
const MOMENT_MAX_W = 960;
const MOMENT_JPEG_QUALITY = 0.72;

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.preload = 'auto';
    v.onloadeddata = () => resolve(v);
    v.onerror = () => reject(new Error('video load failed'));
    v.src = url;
  });
}

function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); v.removeEventListener('seeked', done); resolve(); };
    const timer = setTimeout(done, 3000);
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });
}

export interface MomentImage { dataUrl: string; w: number; h: number }

/** Rend chaque moment de la vidéo (frame + calques + bloc d'angles) en JPEG compressé. */
export async function renderMoments(rec: Recording, moments: CoteMoment[], discipline: Discipline): Promise<MomentImage[]> {
  const v = await loadVideo(rec.url);
  try {
    const scale = Math.min(1, MOMENT_MAX_W / v.videoWidth);
    const outW = Math.round(v.videoWidth * scale), outH = Math.round(v.videoHeight * scale);
    const images: MomentImage[] = [];
    for (const m of moments) {
      await seek(v, m.t);
      const layers = m.layers.map(l => ({ ...l, visible: true }));
      const rows = measuredCotes(layers, discipline).map(c => ({
        label: i18n.t(`guide.${c.key}`), range: formatRange(c.range), angle: c.angle, status: c.status,
      }));
      const canvas = composeFrame(v, outW, outH, layers, m.layers[0].refSize, { title: i18n.t('guide.title'), rows });
      images.push({ dataUrl: canvas.toDataURL('image/jpeg', MOMENT_JPEG_QUALITY), w: canvas.width, h: canvas.height });
    }
    return images;
  } finally {
    v.removeAttribute('src');
    v.load();
  }
}
