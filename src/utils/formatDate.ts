/** Convert an ISO date string (YYYY-MM-DD) to DD/MM/YYYY. */
export function formatDateFR(iso: string | undefined | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** Generate a sortable file-name timestamp: YYYY-MM-DD_HHhMMmSS */
export function fileTimestamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}h${p(date.getMinutes())}m${p(date.getSeconds())}`;
}

/** Formate les noms auto-générés pour l'affichage avec date + heure.
 *  "Vidéo_2024-01-05_14h30m00.webm"     → "Vidéo · 05/01/2024 14:30"
 *  "Capture_A_2024-01-05_14h30m00.png"  → "Capture A · 05/01/2024 14:30"
 *  Anciens noms ISO toujours supportés. */
export function stripTimestamp(name: string): string {
  const base = name.replace(/\.[^.]+$/, '');
  // Nouveau format : Préfixe_YYYY-MM-DD_HHhMMmSS
  const m = base.match(/^(.+?)_(\d{4})-(\d{2})-(\d{2})_(\d{2})h(\d{2})m\d{2}$/);
  if (m) {
    const [, prefix, yyyy, mm, dd, hh, min] = m;
    return `${prefix} · ${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }
  // Ancien format ISO : Recording_YYYY-MM-DDTHH-MM-…
  const old = base.match(/^(Recording|Capture[^_]*)_(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/);
  if (old) {
    const [, prefix, yyyy, mm, dd, hh, min] = old;
    return `${prefix} · ${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }
  return base;
}

/** Nom affiché d'une capture / vidéo : renommage utilisateur sinon nom de fichier formaté.
 *  Partagé par le panneau Médias et le sélecteur de source pour qu'ils restent identiques. */
export function mediaLabel(labels: Record<string, string>, item: { id: string; name: string }): string {
  return labels[item.id] ?? stripTimestamp(item.name);
}
