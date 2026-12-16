import { describe, it, expect } from 'vitest';
import { stripTimestamp } from '../utils/formatDate';
import { measuredCotes } from '../data/referenceAngles';
import { drawAnglePanel } from '../utils/captureFrame';
import type { Layer, AngleElement } from '../types';

describe('stripTimestamp (nom affiché des captures)', () => {
  it('reprend le nom du fichier importé, sans extension', () => {
    expect(stripTimestamp('Vélo client face.jpeg')).toBe('Vélo client face');
  });
  it('formate les captures faites dans l\'app', () => {
    expect(stripTimestamp('Capture_A_2024-01-05_14h30m00.png')).toBe('Capture_A · 05/01/2024 14:30');
  });
});

const angle = (deg: number): AngleElement => ({
  type: 'angle', id: `a${deg}`, p0: { x: 0, y: 0 }, p1: { x: 1, y: 1 }, p2: { x: 2, y: 0 },
  color: '#fff', strokeWidth: 2, angle: deg,
});
const layer = (coteKey: string, angles: number[], visible = true): Layer =>
  ({ id: coteKey, name: coteKey, visible, opacity: 100, locked: false, coteKey, elements: angles.map(angle) });

describe('measuredCotes (bloc d\'angles de la capture)', () => {
  it('statut ok / warn / error selon la plage de référence (extension genou 139–145°)', () => {
    expect(measuredCotes([layer('kneeExtension', [142])], 'route')[0]).toMatchObject({ key: 'kneeExtension', status: 'ok' });
    expect(measuredCotes([layer('kneeExtension', [148])], 'route')[0].status).toBe('warn');
    expect(measuredCotes([layer('kneeExtension', [160])], 'route')[0].status).toBe('error');
  });
  it('garde l\'angle le plus proche du centre, inclut les calques masqués, ignore ceux sans angle', () => {
    expect(measuredCotes([layer('kneeExtension', [160, 141])], 'route')[0].angle).toBe(141);
    expect(measuredCotes([layer('kneeExtension', [142], false)], 'route')[0].angle).toBe(142);
    expect(measuredCotes([layer('kneeExtension', [])], 'route')).toEqual([]);
  });
});

describe('drawAnglePanel', () => {
  it('écrit chaque valeur dans la couleur de son statut', () => {
    const drawn: { text: string; color: string }[] = [];
    const ctx = {
      fillStyle: '', font: '', textAlign: '', textBaseline: '',
      fillRect() {}, beginPath() {}, arc() {}, fill() {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      fillText(this: { fillStyle: string }, text: string) { drawn.push({ text, color: this.fillStyle }); },
    } as unknown as CanvasRenderingContext2D;
    drawAnglePanel(ctx, 1280, 324, 720, 'Guide des cotes', [
      { label: 'Extension du genou', range: '139–145°', angle: 142.4, status: 'ok' },
      { label: 'Angle du tronc', range: '40–50°', angle: 61, status: 'error' },
    ]);
    expect(drawn).toContainEqual({ text: '142°', color: '#4ade80' });
    expect(drawn).toContainEqual({ text: '61°', color: '#ef4444' });
    expect(drawn.map(d => d.text)).toContain('Extension du genou');
  });
});

describe('useAppMedia — suppression d\'une capture faite pendant la session', () => {
  it('efface le fichier disque une fois son chemin connu', async () => {
    const { renderHook, act, waitFor } = await import('@testing-library/react');
    const { useAppMedia } = await import('../hooks/useAppMedia');
    const { vi } = await import('vitest');
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const sessionsDeleteCapture = vi.fn();
    (window as unknown as { electronAPI: unknown }).electronAPI = { sessionsDeleteCapture };
    const sessions = {
      activeSession: { id: 's', folderPath: '/s' },
      saveCapture: vi.fn(() => Promise.resolve('/s/captures/Capture_A.png')),
    } as never;
    const { result } = renderHook(() => useAppMedia({
      splitMode: false, activePaneIndex: 0, setPaneBSource: () => {}, sessions,
      persistRecording: () => {}, removeRecording: () => {},
    }));
    act(() => result.current.handleCapture(new Blob(), 'Capture_A.png'));
    await waitFor(() => expect(result.current.captures[0].filePath).toBe('/s/captures/Capture_A.png'));
    act(() => result.current.handleDeleteCapture('Capture_A.png'));
    expect(sessionsDeleteCapture).toHaveBeenCalledWith({ filePath: '/s/captures/Capture_A.png' });
  });
});

describe('SourceSelector — suit le renommage du panneau Médias', () => {
  it('affiche le nom renommé des captures et vidéos', async () => {
    const { render } = await import('@testing-library/react');
    const { createElement } = await import('react');
    const { SourceSelector } = await import('../components/VideoPane');
    const cap = { id: 'Capture_A_2024-01-05_14h30m00.png', name: 'Capture_A_2024-01-05_14h30m00.png', url: '', createdAt: new Date() };
    const rec = { id: 'v.webm', name: 'v.webm', url: '', createdAt: new Date(), duration: 3 };
    const { container } = render(createElement(SourceSelector, {
      source: { type: 'none' } as never, devices: [], recordings: [rec], captures: [cap],
      captureLabels: { [cap.id]: 'Profil droit' }, recordingLabels: { 'v.webm': 'Pédalage' },
      label: 'Source', onChange: () => {},
    }));
    const texts = Array.from(container.querySelectorAll('option')).map(o => o.textContent);
    expect(texts).toContain('Profil droit');
    expect(texts).toContain('Pédalage');
  });
});

describe('CaptureSlot (compte rendu) — nom des captures', () => {
  it('affiche le nom renommé, sinon le nom de fichier formaté', async () => {
    const { render } = await import('@testing-library/react');
    const { createElement } = await import('react');
    const { CaptureSlot } = await import('../components/report/ReportWidgets');
    const a = { id: 'a.png', name: 'a.png', url: '', createdAt: new Date() };
    const b = { id: 'Capture_A_2024-01-05_14h30m00.png', name: 'Capture_A_2024-01-05_14h30m00.png', url: '', createdAt: new Date() };
    const { container } = render(createElement(CaptureSlot, {
      label: 'Avant', selected: ['a.png'], all: [a, b], labels: { 'a.png': 'Profil droit' },
      onToggle: () => {}, onMoveAll: () => {},
    }));
    const names = Array.from(container.querySelectorAll('span[title]')).map(s => s.textContent);
    expect(names).toEqual(['Profil droit', 'Capture_A · 05/01/2024 14:30']); // sélectionnée, puis disponible
  });
});
