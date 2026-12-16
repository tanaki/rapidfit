import { describe, it, expect, vi } from 'vitest';
import { DEFAULT_REPORT } from '../types';

// jsPDF factice : enregistre les textes écrits, le reste ne fait rien.
const texts: string[] = [];
vi.mock('jspdf', () => ({
  default: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    constructor() {
      return new Proxy(this, {
        get(target, prop) {
          if (prop in target) return target[prop as keyof typeof target];
          if (prop === 'text') return (t: string | string[]) => { texts.push(...[t].flat()); };
          if (prop === 'getTextWidth') return () => 10;
          if (prop === 'splitTextToSize') return (t: string) => [t];
          if (prop === 'getNumberOfPages') return () => 1;
          if (prop === 'output') return () => new Blob();
          return () => undefined;
        },
      });
    }
  },
}));

describe('generatePDF — nom des captures', () => {
  it('écrit le nom (renommé ou formaté) sous chaque capture', async () => {
    const { generatePDF } = await import('../utils/reportPdf');
    const a = { id: 'a.png', name: 'a.png', url: 'blob:a', createdAt: new Date() };
    const b = { id: 'Capture_B_2024-01-05_14h30m00.png', name: 'Capture_B_2024-01-05_14h30m00.png', url: 'blob:b', createdAt: new Date() };
    await generatePDF(
      { ...DEFAULT_REPORT, capturesBefore: [a.id], capturesAfter: [b.id] },
      [a, b], null, null, { name: '' } as never, { 'a.png': 'Profil droit' },
    );
    expect(texts).toContain('Profil droit');
    expect(texts).toContain('Capture_B · 05/01/2024 14:30');
  });
});
