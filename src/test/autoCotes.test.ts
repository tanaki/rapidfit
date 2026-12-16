import { describe, it, expect } from 'vitest';
import { pickCoteFrames, type PoseFrame } from '../utils/autoCotes';
import type { AngleElement, HVAngleElement } from '../types';

/** Pose synthétique : seul le genou bouge (plus il avance, plus la jambe est fléchie). */
function frame(t: number, kneeX: number, shoulderY = 40): PoseFrame {
  return {
    t,
    points: {
      head: { x: 70, y: 20 }, shoulder: { x: 60, y: shoulderY }, elbow: { x: 75, y: 60 }, wrist: { x: 90, y: 70 },
      hip: { x: 20, y: 60 }, knee: { x: kneeX, y: 100 }, ankle: { x: 30, y: 150 }, toes: { x: 45, y: 155 },
    },
  };
}

const frames = [frame(0, 40, 38), frame(0.1, 25, 40), frame(0.2, 60, 42), frame(0.3, 45, 44), frame(0.4, 30, 46)];

describe('pickCoteFrames', () => {
  it('mesure les cotes « jambe tendue » sur la frame au genou le plus ouvert', () => {
    const picks = pickCoteFrames(frames, 'route');
    expect(picks.find(p => p.key === 'kneeExtension')?.t).toBe(0.1);
    expect(picks.find(p => p.key === 'ankleExtension')?.t).toBe(0.1);
  });

  it('mesure les cotes « jambe fléchie » sur la frame au genou le plus fermé', () => {
    const picks = pickCoteFrames(frames, 'route');
    expect(picks.find(p => p.key === 'ankleKneeFlex')?.t).toBe(0.2);
    expect(picks.find(p => p.key === 'hipAngle')?.t).toBe(0.2);
  });

  it('prend la frame médiane pour la posture et mesure le tronc par rapport à l’horizontale', () => {
    const trunk = pickCoteFrames(frames, 'route').find(p => p.key === 'trunkAngle')!;
    expect(trunk.t).toBe(0.2); // épaule à y=42 : valeur médiane des 5 frames
    const el = trunk.el as HVAngleElement;
    expect(el.type).toBe('hv-angle');
    expect(el.mode).toBe('h');
  });

  it('mesure épaule et coude sur la même frame de posture que le tronc (1 capture)', () => {
    const picks = pickCoteFrames(frames, 'route');
    const t = picks.find(p => p.key === 'trunkAngle')!.t;
    expect(picks.filter(p => ['shoulderAngle', 'elbowAngle'].includes(p.key)).every(p => p.t === t)).toBe(true);
  });

  it('construit des angles 3 points cohérents (sommet = articulation mesurée)', () => {
    const knee = pickCoteFrames(frames, 'route').find(p => p.key === 'kneeExtension')!.el as AngleElement;
    expect(knee.type).toBe('angle');
    expect(knee.p1).toEqual(frames[1].points.knee);
    expect(knee.angle).toBeGreaterThan(0);
  });

  it('ignore les cotes sans plage pour la discipline et le contrôle visuel', () => {
    const keys = pickCoteFrames(frames, 'vtt').map(p => p.key);
    expect(keys).not.toContain('trunkAngle');      // pas de plage en VTT
    expect(keys).not.toContain('tibialAlignment'); // contrôle visuel
    expect(keys).toContain('kneeExtension');
  });

  it('donne une couleur différente à chaque calque', () => {
    const colors = pickCoteFrames(frames, 'route', ['#a', '#b', '#c', '#d', '#e', '#f', '#g']).map(p => p.el.color);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it('ne renvoie rien sans frames', () => {
    expect(pickCoteFrames([], 'route')).toEqual([]);
  });
});
