/**
 * Sauvegarde à sens unique de Documents/RapidFit vers un dossier choisi par
 * l'utilisateur (disque externe, NAS, dossier Google Drive / Dropbox / iCloud…).
 *
 * - Copie : infos (JSON), comptes rendus PDF, captures. Jamais les vidéos.
 * - Incrémentale : un fichier n'est recopié que si sa taille ou sa date change.
 * - Sens unique : l'ordinateur reste la référence ; rien n'est supprimé côté
 *   sauvegarde (une session effacée par erreur reste récupérable).
 *
 * Module sans dépendance Electron pour pouvoir être testé avec Vitest.
 */
import path from 'path';
import fs from 'fs/promises';

const VIDEO_EXT = new Set(['.webm', '.mp4', '.mov', '.mkv', '.avi', '.m4v']);
const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

/** Nom du dossier créé dans la destination choisie. */
export const BACKUP_DIRNAME = 'RapidFit-sauvegarde';

/** Le fichier (chemin relatif à la racine RapidFit) fait-il partie de la sauvegarde ? */
export function shouldBackup(relPath: string): boolean {
  const parts = relPath.split(/[\\/]+/).filter(Boolean);
  if (!parts.length) return false;
  const name = parts[parts.length - 1];
  if (IGNORED_NAMES.has(name) || name.startsWith('~$') || name.endsWith('.tmp')) return false;
  // Dossiers de vidéos de session
  if (parts.slice(0, -1).includes('videos')) return false;
  const lower = name.toLowerCase();
  // Vidéos et leurs sidecars (« clip.webm.info.json »)
  const ext = path.extname(lower);
  if (VIDEO_EXT.has(ext)) return false;
  if (lower.endsWith('.info.json') && VIDEO_EXT.has(path.extname(lower.slice(0, -'.info.json'.length)))) return false;
  return true;
}

/** Refuse une destination à l'intérieur de la source (ou l'inverse) → boucle infinie. */
export function isNested(a: string, b: string): boolean {
  const ra = path.resolve(a) + path.sep;
  const rb = path.resolve(b) + path.sep;
  return ra.startsWith(rb) || rb.startsWith(ra);
}

export interface BackupResult {
  ok: boolean;
  copied: number;
  unchanged: number;
  errors: string[];
  destination: string;
  finishedAt: string;
}

async function walk(root: string, rel = ''): Promise<string[]> {
  const out: string[] = [];
  let entries: import('fs').Dirent[];
  try { entries = await fs.readdir(path.join(root, rel), { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    const r = rel ? path.join(rel, e.name) : e.name;
    if (e.isDirectory()) {
      if (e.name === 'videos' || IGNORED_NAMES.has(e.name)) continue;
      out.push(...await walk(root, r));
    } else if (e.isFile() && shouldBackup(r)) {
      out.push(r);
    }
  }
  return out;
}

/**
 * Copie `srcRoot` → `<destParent>/RapidFit-sauvegarde`.
 * Ne lève jamais : les erreurs fichier par fichier sont collectées.
 */
export async function runBackup(srcRoot: string, destParent: string): Promise<BackupResult> {
  const destination = path.join(destParent, BACKUP_DIRNAME);
  const result: BackupResult = { ok: false, copied: 0, unchanged: 0, errors: [], destination, finishedAt: '' };
  const done = () => { result.finishedAt = new Date().toISOString(); result.ok = result.errors.length === 0; return result; };

  try {
    const st = await fs.stat(destParent);
    if (!st.isDirectory()) throw new Error('not a directory');
  } catch {
    result.errors.push(`Dossier de sauvegarde introuvable : ${destParent}`);
    return done();
  }
  if (isNested(srcRoot, destination)) {
    result.errors.push('Le dossier de sauvegarde ne peut pas être dans le dossier RapidFit (ni l\'inverse).');
    return done();
  }

  const files = await walk(srcRoot);
  for (const rel of files) {
    const src = path.join(srcRoot, rel);
    const dst = path.join(destination, rel);
    try {
      const s = await fs.stat(src);
      let same = false;
      try {
        const d = await fs.stat(dst);
        // Tolérance 2 s : certains systèmes (FAT, SMB, Drive) arrondissent les dates.
        same = d.size === s.size && Math.abs(d.mtimeMs - s.mtimeMs) < 2000;
      } catch { /* absent côté sauvegarde */ }
      if (same) { result.unchanged++; continue; }
      await fs.mkdir(path.dirname(dst), { recursive: true });
      // Écriture via fichier temporaire + rename : jamais de fichier à moitié copié.
      const tmp = `${dst}.rapidfit-tmp`;
      await fs.copyFile(src, tmp);
      await fs.utimes(tmp, s.atime, s.mtime);
      await fs.rename(tmp, dst);
      result.copied++;
    } catch (e) {
      result.errors.push(`${rel} : ${(e as Error).message}`);
    }
  }
  return done();
}
