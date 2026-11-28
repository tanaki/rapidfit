import { describe, it, expect, beforeEach } from 'vitest';
import os from 'os';
import path from 'path';
import fs from 'fs/promises';
import { shouldBackup, isNested, runBackup, BACKUP_DIRNAME } from './backup';

describe('shouldBackup', () => {
  it('garde infos, PDF et captures', () => {
    expect(shouldBackup('clients.json')).toBe(true);
    expect(shouldBackup('clients/c1/sessions/s1/report.json')).toBe(true);
    expect(shouldBackup('clients/c1/sessions/s1/reports/Compte_rendu.pdf')).toBe(true);
    expect(shouldBackup('clients/c1/sessions/s1/captures/cap.png')).toBe(true);
    expect(shouldBackup('clients/c1/sessions/s1/captures/cap.png.info.json')).toBe(true);
  });
  it('exclut les vidéos et leurs sidecars', () => {
    expect(shouldBackup('clients/c1/sessions/s1/videos/a.webm')).toBe(false);
    expect(shouldBackup('clients/c1/sessions/s1/videos/a.webm.info.json')).toBe(false);
    expect(shouldBackup('clients/c1/sessions/s1/import.MP4')).toBe(false);
    expect(shouldBackup('clients/c1/sessions/s1/clip.mov.info.json')).toBe(false);
  });
  it('exclut les fichiers système', () => {
    expect(shouldBackup('clients/.DS_Store')).toBe(false);
  });
});

describe('isNested', () => {
  it('détecte les dossiers imbriqués', () => {
    expect(isNested('/a/RapidFit', '/a/RapidFit/backup')).toBe(true);
    expect(isNested('/a/RapidFit', '/a')).toBe(true);
    expect(isNested('/a/RapidFit', '/b/Drive')).toBe(false);
    expect(isNested('/a/RapidFit', '/a/RapidFit2')).toBe(false);
  });
});

describe('runBackup', () => {
  let src: string, dest: string;
  beforeEach(async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rf-backup-'));
    src = path.join(root, 'RapidFit'); dest = path.join(root, 'Drive');
    const s1 = path.join(src, 'clients', 'c1', 'sessions', 's1');
    await fs.mkdir(path.join(s1, 'videos'), { recursive: true });
    await fs.mkdir(path.join(s1, 'captures'), { recursive: true });
    await fs.mkdir(path.join(s1, 'reports'), { recursive: true });
    await fs.mkdir(dest);
    await fs.writeFile(path.join(src, 'clients.json'), '[]');
    await fs.writeFile(path.join(s1, 'report.json'), '{"a":1}');
    await fs.writeFile(path.join(s1, 'captures', 'cap.png'), 'png');
    await fs.writeFile(path.join(s1, 'reports', 'cr.pdf'), 'pdf');
    await fs.writeFile(path.join(s1, 'videos', 'v.webm'), 'video');
    await fs.writeFile(path.join(s1, 'videos', 'v.webm.info.json'), '{}');
  });

  it('copie tout sauf les vidéos, puis seulement ce qui change', async () => {
    const r1 = await runBackup(src, dest);
    expect(r1.ok).toBe(true);
    expect(r1.copied).toBe(4);
    const out = path.join(dest, BACKUP_DIRNAME, 'clients', 'c1', 'sessions', 's1');
    expect(await fs.readFile(path.join(out, 'reports', 'cr.pdf'), 'utf-8')).toBe('pdf');
    await expect(fs.access(path.join(out, 'videos'))).rejects.toThrow();

    const r2 = await runBackup(src, dest);
    expect(r2.copied).toBe(0);
    expect(r2.unchanged).toBe(4);

    await fs.writeFile(path.join(src, 'clients', 'c1', 'sessions', 's1', 'report.json'), '{"a":22}');
    const r3 = await runBackup(src, dest);
    expect(r3.copied).toBe(1);
    expect(await fs.readFile(path.join(out, 'report.json'), 'utf-8')).toBe('{"a":22}');
  });

  it('ne supprime rien côté sauvegarde (sens unique)', async () => {
    await runBackup(src, dest);
    await fs.rm(path.join(src, 'clients', 'c1', 'sessions', 's1', 'reports', 'cr.pdf'));
    await runBackup(src, dest);
    const kept = path.join(dest, BACKUP_DIRNAME, 'clients', 'c1', 'sessions', 's1', 'reports', 'cr.pdf');
    expect(await fs.readFile(kept, 'utf-8')).toBe('pdf');
  });

  it('refuse un dossier inexistant ou imbriqué', async () => {
    expect((await runBackup(src, path.join(dest, 'nope'))).ok).toBe(false);
    expect((await runBackup(src, src)).ok).toBe(false);
  });
});
