import { useEffect } from 'react';
import { describe, it, expect } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { useLayers } from '../hooks/useLayers';
import { AnnotationCanvas } from '../components/AnnotationCanvas';
import type { Tool } from '../types';

// Harnais : même câblage que l'app (chaque tracé crée son calque via addElementOnNewLayer).
let api: ReturnType<typeof useLayers>;
function Harness({ tool }: { tool: Tool }) {
  const ls = useLayers('Calque 1');
  useEffect(() => { api = ls; });
  return (
    <AnnotationCanvas
      layers={ls.layers} activeLayerId={ls.activeLayerId} tool={tool}
      color="#f00" strokeWidth={2} filled={false}
      onAddElement={(_, el) => ls.addElementOnNewLayer(el)}
      onEraseAt={() => {}} onUpdateElement={() => {}} onDeleteElement={() => {}} onBeginDrag={() => {}}
    />
  );
}

function drag(canvas: HTMLElement, x: number) {
  fireEvent.mouseDown(canvas, { clientX: x, clientY: 10 });
  fireEvent.mouseMove(canvas, { clientX: x + 40, clientY: 50 });
  fireEvent.mouseUp(canvas, { clientX: x + 40, clientY: 50 });
}

const hvLayers = () => api.layers.filter(l => l.elements.some(e => e.type === 'hv-angle'));

describe.each(['h-angle', 'v-angle'] as const)('outil %s', tool => {
  it('crée un nouveau calque à chaque angle', () => {
    const { container } = render(<Harness tool={tool} />);
    const canvas = container.querySelector('canvas')!;
    drag(canvas, 10);
    drag(canvas, 100);
    expect(hvLayers()).toHaveLength(2);
  });

  it('supprimer puis recréer : l\'angle crée toujours son calque', () => {
    const { container } = render(<Harness tool={tool} />);
    const canvas = container.querySelector('canvas')!;
    drag(canvas, 10);
    const created = api.activeLayerId;
    // Annuler retire le calque créé mais laisse l'id actif pointer dessus.
    act(() => api.undo());
    expect(api.layers.find(l => l.id === created)).toBeUndefined();
    drag(canvas, 10);
    expect(hvLayers()).toHaveLength(1);
    // Suppression du calque : repli sur un calque verrouillé.
    act(() => api.layerActions.onToggleLock(api.layers[0].id));
    act(() => api.layerActions.onDelete(api.activeLayerId));
    drag(canvas, 100);
    expect(hvLayers()).toHaveLength(1);
    expect(api.layers).toHaveLength(2);
  });
});
