import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useState } from 'react';
import { useAppSession } from '../hooks/useAppSession';
import { useLayers } from '../hooks/useLayers';
import type { Capture, Client, PaneSource, PersistedSessionState, Session } from '../types';

const client = { id: 'c', nom: 'Test', prenom: 'Demo', folderPath: '/c' } as Client;
const session = (id: string) => ({ id, clientId: 'c', folderPath: `/${id}`, discipline: 'route' }) as Session;
const line = { type: 'line' as const, id: 'l1', p1: { x: 0, y: 0 }, p2: { x: 9, y: 9 }, color: '#f00', strokeWidth: 2 };
const cap = { id: 'photo.png', name: 'photo.png', url: 'x' } as Capture;

function setup(first: Session, disk: PersistedSessionState | null = null) {
  const saved: Record<string, PersistedSessionState> = {};
  const noop = vi.fn();
  const hook = renderHook(() => {
    const [active, setActive] = useState<Session | null>(first);
    const [activeImage, setActiveImage] = useState<Capture | null>(null);
    const [paneBSource, setPaneBSource] = useState<PaneSource>({ type: 'none' });
    const singleLayers = useLayers('A');
    const paneLayers1 = useLayers('B');
    const ref = { current: null };
    const sessions = {
      clients: [client], isLoading: false, activeClient: client, activeSession: active,
      createSession: async () => session('nouvelle'),
      setActiveSession: async (_: Client, s: Session) => { setActive(s); },
      deleteSession: async () => { setActive(null); return true; },
      loadSessionAssets: async () => ({ captures: [cap], recordings: [] }),
      loadSessionState: async () => disk,
      saveSessionState: async (folder: string, s: PersistedSessionState) => { saved[folder] = s; },
      saveReport: noop,
    };
    const app = useAppSession({
      sessions: sessions as never, singleLayers, paneLayers1, paneRef0: ref, paneRef1: ref,
      isLiveMode: false, deviceId: '', activeRecording: null, activeImage, paneBSource,
      splitMode: false, setSplitMode: noop, captureLabels: {}, recordingLabels: {},
      setCaptures: noop, setRecordings: noop, setActiveRecording: noop, setActiveImage,
      setIsLiveMode: noop, setPaneBSource, setCaptureLabels: noop, setRecordingLabels: noop,
      setSavedVideoRectA: noop, setSavedVideoRectB: noop, setRestoreSeekA: noop, setRestoreSeekB: noop,
    });
    return { app, singleLayers, paneLayers1, activeImage, setActiveImage, paneBSource };
  });
  const elements = () => [...hook.result.current.singleLayers.layers, ...hook.result.current.paneLayers1.layers].flatMap(l => l.elements);
  const draw = () => act(() => {
    hook.result.current.singleLayers.addElementOnNewLayer(line);
    hook.result.current.paneLayers1.addElementOnNewLayer(line);
    hook.result.current.setActiveImage(cap);
  });
  return { ...hook, saved, elements, draw };
}

const create = { discipline: 'route' as const, bikeFitDate: '2026-12-23' };

describe('changement de session', () => {
  it('nouvelle session : les annotations restent chez l\'ancienne et quittent l\'écran', async () => {
    const h = setup(session('ancienne'));
    await act(async () => {});
    h.draw();
    await act(() => h.result.current.app.handleCreateSessionForClient('c', create));
    expect(h.saved['/ancienne'].paneA.layers.flatMap(l => l.elements)).toHaveLength(1);
    expect(h.saved['/ancienne'].paneB.layers.flatMap(l => l.elements)).toHaveLength(1);
    expect(h.elements()).toHaveLength(0);
    expect(h.result.current.singleLayers.history).toHaveLength(0); // Ctrl+Z ne les ramène pas
    expect(h.result.current.activeImage).toBeNull();
  });

  it('suppression de la session active : ses annotations quittent l\'écran', async () => {
    const h = setup(session('ancienne'));
    await act(async () => {});
    h.draw();
    await act(() => h.result.current.app.handleDeleteSession(session('ancienne')));
    expect(h.elements()).toHaveLength(0);
  });

  it('réouverture : l\'image affichée est restaurée dans chaque panneau', async () => {
    const pane = { source: { type: 'image' as const, captureId: 'photo.png' }, playbackTime: 0, layers: [], activeLayerId: '' };
    const h = setup(session('ancienne'), { paneA: pane, paneB: pane });
    await act(async () => {});
    expect(h.result.current.activeImage).toBe(cap);
    expect(h.result.current.paneBSource).toEqual({ type: 'image', capture: cap });
  });
});

describe('suppression de calque', () => {
  it('ne vise que la source affichée', () => {
    const { result } = renderHook(() => useLayers('Calque 1'));
    const l = (id: string, sourceKey: string) => ({ id, name: id, visible: true, opacity: 100, locked: false, elements: [], sourceKey });
    act(() => result.current.importLayers([l('autre', 'rec:2'), l('a', 'rec:1'), l('b', 'rec:1')], 'b'));
    act(() => result.current.layerActions.onDelete('b', 'rec:1'));
    expect(result.current.activeLayerId).toBe('a'); // et non « autre », masqué
    act(() => result.current.layerActions.onDelete('a', 'rec:1'));
    expect(result.current.layers.map(x => x.id)).toEqual(['autre', 'a']); // dernier de sa vidéo
  });
});
