import { useState, useRef, useCallback } from 'react';
import type { Layer, AnnotationElement } from '../types';
import { uid } from '../utils/uid';
import { rescaleElement } from '../utils/canvas';
import { layerMatchesSource } from '../utils/sourceScope';
import i18n from '../i18n';

function makeLayer(name: string): Layer {
  return { id: uid(), name, visible: true, opacity: 100, locked: false, elements: [] };
}

/**
 * Prochain numéro libre pour un nom de calque auto-numéroté (« Calque {n} »,
 * « Trajectoire {n} »…). On prend le plus petit entier ≥ 1 non utilisé parmi les
 * calques de la même source : la numérotation repart de 1 dans une nouvelle
 * session et réutilise les numéros libérés par une suppression.
 */
export function nextLayerName(template: string, layers: Layer[], sourceKey?: string): string {
  const [before, after = ''] = template.split('{n}');
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc(before)}(\\d+)${esc(after)}$`);
  const used = new Set<number>();
  for (const l of layers) {
    if (sourceKey !== undefined && l.sourceKey !== undefined && l.sourceKey !== sourceKey) continue;
    const m = re.exec(l.name);
    if (m) used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n++;
  return `${before}${n}${after}`;
}

const defaultTemplate = () => i18n.t('layers.default', { n: '{n}' });

export function useLayers(initialName = 'Calque 1') {
  // Create the initial layer once — stable via ref so both useState calls share the same id
  const initRef = useRef<Layer | null>(null);
  if (!initRef.current) initRef.current = makeLayer(initialName);

  const [layers, setLayers] = useState<Layer[]>([initRef.current]);
  const [activeLayerId, setActiveLayerId] = useState<string>(initRef.current.id);
  const [history, setHistory] = useState<Layer[][]>([]);
  const [future, setFuture] = useState<Layer[][]>([]);

  const pushHistory = useCallback((prev: Layer[]) => {
    setHistory(h => [...h.slice(-49), prev]);
    setFuture([]);
  }, []);

  const updateLayers = useCallback((fn: (prev: Layer[]) => Layer[]) => {
    setLayers(prev => { pushHistory(prev); return fn(prev); });
  }, [pushHistory]);

  const addElement = useCallback((layerId: string, el: AnnotationElement) => {
    updateLayers(prev => prev.map(l =>
      l.id === layerId ? { ...l, elements: [...l.elements, el] } : l
    ));
  }, [updateLayers]);

  // Crée automatiquement un nouveau calque pour chaque annotation
  const addElementOnNewLayer = useCallback((el: AnnotationElement, cueTime?: number, sourceKey?: string) => {
    const newLayer = makeLayer(nextLayerName(defaultTemplate(), layers, sourceKey));
    setHistory(h => [...h.slice(-49), layers]);
    setFuture([]);
    setLayers(prev => [...prev, { ...newLayer, elements: [el], cueTime, sourceKey }]);
    setActiveLayerId(newLayer.id);
  }, [layers]);

  /** Analyse auto : un calque par cote (angle + timing), en une seule étape d'annulation.
   *  Les anciens calques liés à ces cotes sur la même source sont seulement déliés
   *  (leur contenu est conservé). */
  const addCoteLayers = useCallback((items: { name: string; coteKey: string; cueTime: number; el: AnnotationElement }[], sourceKey?: string, refSize?: { w: number; h: number }) => {
    if (!items.length) return;
    const keys = new Set(items.map(i => i.coteKey));
    const created = items.map(i => ({ ...makeLayer(i.name), elements: [i.el], coteKey: i.coteKey, cueTime: i.cueTime, sourceKey, refSize }));
    updateLayers(prev => [
      ...prev.map(l => (l.coteKey && keys.has(l.coteKey) && layerMatchesSource(l, sourceKey ?? null) ? { ...l, coteKey: undefined } : l)),
      ...created,
    ]);
    setActiveLayerId(created[0].id);
  }, [updateLayers]);

  /** Crée un calque nommé vide ; retourne l'id du calque.
   *  Si `name` contient `{n}`, il est remplacé par le prochain numéro libre. */
  const addNamedLayer = useCallback((name: string, sourceKey?: string): string => {
    const newLayer = makeLayer(name.includes('{n}') ? nextLayerName(name, layers, sourceKey) : name);
    setHistory(h => [...h.slice(-49), layers]);
    setFuture([]);
    setLayers(prev => [...prev, { ...newLayer, sourceKey }]);
    setActiveLayerId(newLayer.id);
    return newLayer.id;
  }, [layers]);

  const eraseAt = useCallback((layerId: string, p: { x: number; y: number }, radius: number) => {
    setLayers(prev => prev.map(l => {
      if (l.id !== layerId) return l;
      return { ...l, elements: l.elements.filter(el =>
        el.type !== 'path' || !el.points.some(pt => Math.hypot(pt.x - p.x, pt.y - p.y) < radius)
      )};
    }));
  }, []);

  const updateElement = useCallback((layerId: string, el: AnnotationElement) => {
    setLayers(prev => prev.map(l =>
      l.id === layerId ? { ...l, elements: l.elements.map(e => e.id === el.id ? el : e) } : l
    ));
  }, []);

  const deleteElement = useCallback((layerId: string, elementId: string) => {
    updateLayers(prev => prev.map(l =>
      l.id === layerId ? { ...l, elements: l.elements.filter(e => e.id !== elementId) } : l
    ));
  }, [updateLayers]);

  const beginDrag = useCallback(() => {
    setHistory(h => [...h.slice(-49), layers]);
    setFuture([]);
  }, [layers]);

  const undo = useCallback(() => {
    setHistory(h => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setFuture(f => [layers, ...f]);
      setLayers(prev);
      return h.slice(0, -1);
    });
  }, [layers]);

  const redo = useCallback(() => {
    setFuture(f => {
      if (!f.length) return f;
      const next = f[0];
      setHistory(h => [...h, layers]);
      setLayers(next);
      return f.slice(1);
    });
  }, [layers]);

  const clearActiveLayer = useCallback(() => {
    updateLayers(prev => prev.map(l =>
      l.id === activeLayerId ? { ...l, elements: [] } : l
    ));
  }, [updateLayers, activeLayerId]);

  const layerActions = {
    onAdd: () => {
      const l = makeLayer(nextLayerName(defaultTemplate(), layers));
      setLayers(prev => [...prev, l]);
      setActiveLayerId(l.id);
    },
    onDelete: (id: string) => {
      if (layers.length <= 1) return;
      updateLayers(prev => prev.filter(l => l.id !== id));
      if (activeLayerId === id) {
        setActiveLayerId(layers.find(l => l.id !== id)?.id ?? '');
      }
    },
    onToggleVisible: (id: string) =>
      setLayers(prev => prev.map(l => l.id === id ? { ...l, visible: !l.visible } : l)),
    /** Afficher/masquer d'un coup les calques listés (ceux de la source affichée). */
    onSetAllVisible: (ids: string[], visible: boolean) =>
      setLayers(prev => prev.map(l => ids.includes(l.id) ? { ...l, visible } : l)),
    onToggleLock: (id: string) =>
      setLayers(prev => prev.map(l => l.id === id ? { ...l, locked: !l.locked } : l)),
    onRename: (id: string, name: string) =>
      setLayers(prev => prev.map(l => l.id === id ? { ...l, name } : l)),
    /** `at` : moment et taille de référence de la frame liée (pour le compte rendu). */
    onLinkCote: (id: string, coteKey: string | null, at?: { cueTime?: number; refSize?: { w: number; h: number } }) =>
      setLayers(prev => prev.map(l => l.id === id ? { ...l, coteKey: coteKey ?? undefined, ...at } : l)),
    onOpacity: (id: string, opacity: number) =>
      setLayers(prev => prev.map(l => l.id === id ? { ...l, opacity } : l)),
    onMoveUp: (id: string) => {
      setLayers(prev => {
        const i = prev.findIndex(l => l.id === id);
        if (i >= prev.length - 1) return prev;
        const next = [...prev]; [next[i], next[i + 1]] = [next[i + 1], next[i]]; return next;
      });
    },
    onMoveDown: (id: string) => {
      setLayers(prev => {
        const i = prev.findIndex(l => l.id === id);
        if (i <= 0) return prev;
        const next = [...prev]; [next[i], next[i - 1]] = [next[i - 1], next[i]]; return next;
      });
    },
  };

  // Rescale element coordinates — appelé quand le videoRect change de taille.
  // `sourceKey` : ne rescale que les calques de la source active (les calques
  // d'une autre source ont un aspect différent et ne doivent pas être touchés).
  const rescaleElements = useCallback((sx: number, sy: number, sourceKey?: string | null) => {
    if (sx === 1 && sy === 1) return;
    setLayers(prev => prev.map(l => {
      if (sourceKey !== undefined && !layerMatchesSource(l, sourceKey)) return l;
      const refSize = l.refSize && { w: l.refSize.w * sx, h: l.refSize.h * sy };
      return { ...l, refSize, elements: l.elements.map(el => rescaleElement(el, sx, sy)) };
    }));
  }, []);

  const importLayers = useCallback((srcLayers: Layer[], srcActiveId: string) => {
    setLayers(srcLayers);
    setActiveLayerId(srcActiveId);
    setHistory([]);
    setFuture([]);
  }, []);

  return {
    layers, activeLayerId, setActiveLayerId,
    history, future,
    addElement, addElementOnNewLayer, addNamedLayer, eraseAt, updateElement, deleteElement, beginDrag,
    undo, redo, clearActiveLayer, importLayers, rescaleElements, addCoteLayers,
    layerActions,
  };
}

export type LayersState = ReturnType<typeof useLayers>;
