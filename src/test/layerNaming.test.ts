import { describe, it, expect } from 'vitest';
import { nextLayerName } from '../hooks/useLayers';
import type { Layer } from '../types';

const L = (name: string, sourceKey?: string): Layer =>
  ({ id: name, name, visible: true, opacity: 100, locked: false, elements: [], sourceKey });

describe('nextLayerName', () => {
  it('démarre à 1 sans calque', () => {
    expect(nextLayerName('Calque {n}', [])).toBe('Calque 1');
  });
  it('suit les calques existants', () => {
    expect(nextLayerName('Calque {n}', [L('Calque 1'), L('Calque 2')])).toBe('Calque 3');
  });
  it('réutilise un numéro libéré par une suppression', () => {
    expect(nextLayerName('Calque {n}', [L('Calque 1'), L('Calque 3')])).toBe('Calque 2');
  });
  it('ignore les calques renommés (cotes) et ceux d\'une autre source', () => {
    const layers = [L('Calque 1'), L('Angle du tronc', 'rec:a'), L('Calque 2', 'rec:b')];
    expect(nextLayerName('Calque {n}', layers, 'rec:a')).toBe('Calque 2');
  });
  it('fonctionne pour les trajectoires', () => {
    expect(nextLayerName('Trajectoire {n}', [L('Trajectoire 1'), L('Calque 1')])).toBe('Trajectoire 2');
  });
});
