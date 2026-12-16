/**
 * Analyse automatique des cotes : à partir des poses détectées sur plusieurs
 * frames (≥ 1 tour de pédale), choisit pour chaque cote du guide la frame où
 * elle se mesure et construit l'angle correspondant.
 *
 *   pédale en bas  (genou le plus ouvert)  → genou extension, cheville extension
 *   pédale en haut (genou le plus fermé)   → cheville genou fléchi, angle hanche
 *   posture stable (médiane sur le tour)   → tronc, épaule, coude
 */
import type { AngleElement, Discipline, HVAngleElement, Point, SkeletonKey } from '../types';
import { REFERENCE_ROWS, getRange } from '../data/referenceAngles';
import { computeAngle, computeHVAngle } from './canvas';
import { uid } from './uid';

export interface PoseFrame {
  t: number;
  points: Record<SkeletonKey, Point>;
}

export interface CotePick {
  key: string;
  t: number;
  el: AngleElement | HVAngleElement;
}

type Joints = [SkeletonKey, SkeletonKey, SkeletonKey];
type Moment = 'bottom' | 'top' | 'median';

/** Comment mesurer chaque cote : [point, sommet, point] (ou ligne vs horizontale) et à quel moment. */
const COTE_SPECS: Record<string, { joints: Joints; moment: Moment } | { line: [SkeletonKey, SkeletonKey]; moment: Moment }> = {
  kneeExtension:  { joints: ['hip', 'knee', 'ankle'],      moment: 'bottom' },
  ankleExtension: { joints: ['knee', 'ankle', 'toes'],     moment: 'bottom' },
  ankleKneeFlex:  { joints: ['knee', 'ankle', 'toes'],     moment: 'top' },
  hipAngle:       { joints: ['shoulder', 'hip', 'knee'],   moment: 'top' },
  trunkAngle:     { line: ['hip', 'shoulder'],             moment: 'median' },
  shoulderAngle:  { joints: ['hip', 'shoulder', 'elbow'],  moment: 'median' },
  elbowAngle:     { joints: ['shoulder', 'elbow', 'wrist'], moment: 'median' },
};

const kneeAngle = (f: PoseFrame) => computeAngle(f.points.hip, f.points.knee, f.points.ankle);

function measure(f: PoseFrame, spec: (typeof COTE_SPECS)[string]): number {
  if ('line' in spec) return computeHVAngle(f.points[spec.line[0]], f.points[spec.line[1]], 'h');
  const [a, v, b] = spec.joints;
  return computeAngle(f.points[a], f.points[v], f.points[b]);
}

/** Frame dont la valeur est la plus proche de la médiane (une vraie frame, pas une moyenne). */
function medianFrame(frames: PoseFrame[], value: (f: PoseFrame) => number): PoseFrame {
  const sorted = [...frames].sort((a, b) => value(a) - value(b));
  return sorted[Math.floor(sorted.length / 2)];
}

/** `colors` : une couleur par cote, attribuées dans l'ordre (cyclées si besoin). */
export function pickCoteFrames(frames: PoseFrame[], discipline: Discipline, colors: string[] = ['#22d3ee']): CotePick[] {
  if (!frames.length) return [];
  const bottom = frames.reduce((a, b) => (kneeAngle(b) > kneeAngle(a) ? b : a));
  const top    = frames.reduce((a, b) => (kneeAngle(b) < kneeAngle(a) ? b : a));
  // Une seule frame de posture (tronc médian) : 3 moments par vidéo → 3 captures dans le compte rendu.
  const posture = medianFrame(frames, fr => measure(fr, COTE_SPECS.trunkAngle));

  const rows = REFERENCE_ROWS.filter(row => COTE_SPECS[row.key] && !row.isCheck && getRange(row, discipline));
  return rows.map((row, i) => {
    const spec = COTE_SPECS[row.key];
    const color = colors[i % colors.length];
    const f = spec.moment === 'bottom' ? bottom
            : spec.moment === 'top'    ? top
            : posture;
    const angle = measure(f, spec);
    const el: AngleElement | HVAngleElement = 'line' in spec
      ? { type: 'hv-angle', id: uid(), p1: f.points[spec.line[0]], p2: f.points[spec.line[1]], mode: 'h', angle, color, strokeWidth: 2 }
      : { type: 'angle', id: uid(), p0: f.points[spec.joints[0]], p1: f.points[spec.joints[1]], p2: f.points[spec.joints[2]], angle, color, strokeWidth: 2 };
    return { key: row.key, t: f.t, el };
  });
}
