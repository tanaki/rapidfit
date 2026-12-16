import { describe, it, expect } from 'vitest';
import { coteLayersByVideo, coteMoments } from '../utils/reportCotes';
import type { Layer } from '../types';

const layer = (coteKey: string, cueTime: number | undefined, sourceKey = 'rec:v1', refSize: Layer['refSize'] = { w: 800, h: 450 }): Layer =>
  ({ id: coteKey, name: coteKey, visible: false, opacity: 100, locked: false, elements: [], coteKey, cueTime, sourceKey, refSize });

describe('récap des cotes du compte rendu', () => {
  it('ne garde que les calques liés et redessinables, par vidéo', () => {
    const m = coteLayersByVideo([
      layer('kneeExtension', 1), layer('hipAngle', 2, 'rec:v2'),
      layer('trunkAngle', undefined), layer('elbowAngle', 3, 'img:x'), { ...layer('shoulderAngle', 3), refSize: undefined },
    ]);
    expect([...m.keys()]).toEqual(['v1', 'v2']);
    expect(m.get('v1')!.map(l => l.coteKey)).toEqual(['kneeExtension']);
  });
  it('une capture par moment, pied en bas (extension genou) en premier', () => {
    const moments = coteMoments([
      layer('trunkAngle', 3), layer('hipAngle', 2), layer('kneeExtension', 1),
      layer('ankleKneeFlex', 2), layer('ankleExtension', 1), layer('elbowAngle', 3),
    ]);
    expect(moments.map(m => m.t)).toEqual([1, 2, 3]);
    expect(moments[0].layers.map(l => l.coteKey)).toEqual(['kneeExtension', 'ankleExtension']);
  });
});
