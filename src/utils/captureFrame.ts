import type { Layer } from '../types';
import type { VideoRect } from '../hooks/useVideoRect';
import { renderLayersWithDraft } from './canvas';
import { fileTimestamp } from './formatDate';
import type { AngleStatus } from '../data/referenceAngles';

/** Ligne du bloc d'angles ajouté à droite de la capture (textes déjà traduits). */
export interface CaptureAngleRow { label: string; range: string; angle: number; status: AngleStatus }

// Mêmes teintes que les badges du panneau (green-400 / yellow-400 / red-500).
const STATUS_COLOR: Record<AngleStatus, string> = { ok: '#4ade80', warn: '#facc15', error: '#ef4444' };

/** Dessine le bloc d'angles dans la bande [x, x+w] × [0, h]. Tailles proportionnelles à h
 *  pour rester lisible quelle que soit la résolution source. */
export function drawAnglePanel(
  ctx: CanvasRenderingContext2D, x: number, w: number, h: number, title: string, rows: CaptureAngleRow[],
) {
  const s = h / 720;
  const pad = 16 * s;
  ctx.fillStyle = '#13131f';
  ctx.fillRect(x, 0, w, h);
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#facc15';
  ctx.font = `600 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(title.toUpperCase(), x + pad, pad + 10 * s);

  const rowH = Math.min(52 * s, (h - 50 * s) / Math.max(1, rows.length));
  rows.forEach((r, i) => {
    const y = 50 * s + i * rowH;
    ctx.fillStyle = '#22223b';
    ctx.fillRect(x + pad, y + rowH - s, w - 2 * pad, Math.max(1, s));

    // Valeur mesurée à droite, colorée selon la plage
    const value = `${Math.round(r.angle)}°`;
    ctx.font = `700 ${22 * s}px ui-monospace, monospace`;
    const valueW = ctx.measureText(value).width;
    ctx.fillStyle = STATUS_COLOR[r.status];
    ctx.beginPath();
    ctx.arc(x + w - pad - valueW - 10 * s, y + rowH / 2, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - pad, y + rowH / 2);
    ctx.textAlign = 'left';

    // Libellé (tronqué si besoin) + plage de référence en dessous
    const maxLabelW = w - 2 * pad - valueW - 26 * s;
    ctx.font = `${15 * s}px system-ui, sans-serif`;
    let label = r.label;
    while (label.length > 1 && ctx.measureText(label).width > maxLabelW) label = label.slice(0, -2) + '…';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(label, x + pad, y + rowH * 0.36);
    ctx.fillStyle = '#64748b';
    ctx.font = `${12 * s}px ui-monospace, monospace`;
    ctx.fillText(r.range, x + pad, y + rowH * 0.72);
  });
}

/**
 * Composite a video frame + annotations into a PNG blob at the source's
 * native resolution.
 *
 * - Output size = video.videoWidth × video.videoHeight (or image natural size,
 *   or container CSS size as fallback).
 * - Annotations are always re-rendered at zoom=1 so they align regardless of
 *   the current zoom/pan state the user may have on screen.
 * - `layers` + `videoRect` are required for correct annotation placement.
 *   `videoRect` is in container-CSS-pixel space (from useVideoRect / computeVideoRect).
 */
/** Image source + calques (coords dans `refRect`) + bloc d'angles à droite, à la taille outW×outH. */
export function composeFrame(
  src: CanvasImageSource | null,
  outW: number,
  outH: number,
  layers?: Layer[],
  refRect?: { w: number; h: number } | null,
  angles?: { title: string; rows: CaptureAngleRow[] },
): HTMLCanvasElement {
  // Bloc d'angles : bande ajoutée à droite (pas en surimpression) pour garder l'image intacte.
  const panelW = angles?.rows.length ? Math.round(outH * 0.45) : 0;
  const out = document.createElement('canvas');
  out.width  = outW + panelW;
  out.height = outH;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, outW, outH);
  if (src) ctx.drawImage(src, 0, 0, outW, outH);

  // Annotations. Les coords sont en "content space" (CSS px, origine coin haut-gauche
  // de refRect). On dessine sur un canvas intermédiaire AUX DIMENSIONS DE refRect
  // — indispensable car renderLayersWithDraft applique son propre setTransform
  // (absolu) et écraserait tout scale pré-appliqué. On met ensuite à l'échelle via drawImage.
  if (layers && layers.length > 0 && refRect && refRect.w > 0 && refRect.h > 0) {
    const annotTmp = document.createElement('canvas');
    annotTmp.width  = Math.max(1, Math.round(refRect.w));
    annotTmp.height = Math.max(1, Math.round(refRect.h));
    renderLayersWithDraft(annotTmp.getContext('2d')!, layers, null, undefined, undefined, 1, { x: 0, y: 0 }, refRect.w, refRect.h);
    ctx.drawImage(annotTmp, 0, 0, annotTmp.width, annotTmp.height, 0, 0, outW, outH);
  }

  if (panelW) drawAnglePanel(ctx, outW, panelW, outH, angles!.title, angles!.rows);
  return out;
}

export async function capturePane(
  container: HTMLDivElement,
  paneLabel?: string,
  layers?: Layer[],
  videoRect?: VideoRect | null,
  angles?: { title: string; rows: CaptureAngleRow[] },
): Promise<{ blob: Blob; name: string }> {

  // ── Find source (video or image) ──────────────────────────────────────────
  const videos = Array.from(container.querySelectorAll('video')) as HTMLVideoElement[];
  const video  = videos.find(v => !v.classList.contains('hidden') && v.readyState >= 2) ?? null;
  const imgEl  = !video
    ? (container.querySelector('img') as HTMLImageElement | null)
    : null;

  // ── Determine output resolution (native source size when possible) ────────
  let outW: number;
  let outH: number;
  if (video && video.videoWidth) {
    outW = video.videoWidth;
    outH = video.videoHeight;
  } else if (imgEl && imgEl.naturalWidth) {
    outW = imgEl.naturalWidth;
    outH = imgEl.naturalHeight;
  } else {
    outW = container.clientWidth;
    outH = container.clientHeight;
  }

  const out = composeFrame(
    video && video.videoWidth ? video : imgEl && imgEl.naturalWidth ? imgEl : null,
    outW, outH, layers, videoRect, angles,
  );

  // ── Output ────────────────────────────────────────────────────────────────
  const suffix = paneLabel ? `_${paneLabel}` : '';
  const name   = `Capture${suffix}_${fileTimestamp()}.png`;

  const blob = await new Promise<Blob>((res, rej) =>
    out.toBlob(b => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'),
  );

  return { blob, name };
}
