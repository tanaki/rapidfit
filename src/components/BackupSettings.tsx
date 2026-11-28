import { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

interface BackupResult {
  ok: boolean; copied: number; unchanged: number; errors: string[];
  destination: string; finishedAt: string;
}
interface BackupState {
  enabled: boolean; folder: string | null; last?: BackupResult | null; running?: boolean;
}
interface BackupAPI {
  backupGet: () => Promise<BackupState>;
  backupChooseFolder: () => Promise<{ folder: string | null; error?: string }>;
  backupSet: (p: { enabled?: boolean; folder?: string | null }) => Promise<BackupState>;
  backupRunNow: () => Promise<BackupResult | null>;
  backupOpenFolder: () => Promise<void>;
  onBackupStatus: (cb: (s: { running: boolean; last?: BackupResult | null }) => void) => () => void;
}

const getAPI = () => (window as unknown as { electronAPI?: Partial<BackupAPI> }).electronAPI;

/** Onglet « Sauvegarde » des Paramètres — sauvegarde à sens unique, hors vidéos. */
export function BackupSettings() {
  const { t, i18n } = useTranslation();
  const api = getAPI();
  const available = !!api?.backupGet;
  const [state, setState] = useState<BackupState>({ enabled: false, folder: null });
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!available) return;
    api!.backupGet!().then(s => { setState(s); setRunning(!!s.running); });
    return api!.onBackupStatus?.(st => {
      setRunning(st.running);
      if (st.last !== undefined) setState(prev => ({ ...prev, last: st.last }));
    });
  }, [available]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = useCallback(async () => {
    const res = await api!.backupChooseFolder!();
    if (res.error === 'nested') { setNotice(t('backup.nested')); return; }
    if (!res.folder) return;
    setNotice(null);
    // Choisir un dossier active la sauvegarde automatique.
    setState(await api!.backupSet!({ folder: res.folder, enabled: true }));
  }, [api, t]);

  const toggle = useCallback(async () => {
    setState(await api!.backupSet!({ enabled: !state.enabled }));
  }, [api, state.enabled]);

  const runNow = useCallback(async () => {
    setRunning(true); setNotice(null);
    try {
      const r = await api!.backupRunNow!();
      if (r) setState(prev => ({ ...prev, last: r }));
    } finally { setRunning(false); }
  }, [api]);

  if (!available) {
    return <p className="text-sm text-slate-500">{t('backup.desktopOnly')}</p>;
  }

  const last = state.last;
  const lastDate = last?.finishedAt
    ? new Date(last.finishedAt).toLocaleString(i18n.language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })
    : null;

  return (
    <>
      <p className="text-xs text-slate-500 leading-relaxed">{t('backup.intro')}</p>

      <div className="flex flex-col gap-1">
        <span className="text-sm text-slate-400">{t('backup.folder')}</span>
        <div className="flex gap-2 items-center">
          <div className="flex-1 min-w-0 bg-[#22223b] border border-[#3d3d5c] rounded-lg px-3 py-2 text-sm text-slate-200 truncate"
            title={state.folder ?? ''}>
            {state.folder ?? <span className="text-slate-500">{t('backup.noFolder')}</span>}
          </div>
          <button onClick={choose}
            className="shrink-0 px-3 py-2 text-sm bg-[#22223b] hover:bg-[#2d2d48] text-slate-200 rounded-lg transition-colors">
            {state.folder ? t('backup.change') : t('backup.choose')}
          </button>
        </div>
        <span className="text-[11px] text-slate-600">{t('backup.driveHint')}</span>
      </div>

      <label className={`flex items-center gap-3 ${state.folder ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}>
        <input type="checkbox" checked={state.enabled} disabled={!state.folder} onChange={toggle}
          className="accent-indigo-500 w-4 h-4" />
        <span className="text-sm text-slate-300">{t('backup.auto')}</span>
      </label>

      <div className="flex items-center gap-2">
        <button onClick={runNow} disabled={!state.folder || running}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg transition-colors">
          {running && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {running ? t('backup.running') : t('backup.runNow')}
        </button>
        {last && (
          <button onClick={() => api!.backupOpenFolder!()}
            className="px-3 py-2 text-sm text-slate-300 hover:text-white bg-[#22223b] hover:bg-[#2d2d48] rounded-lg transition-colors">
            {t('backup.open')}
          </button>
        )}
      </div>

      {last && lastDate && (
        <div className={`text-xs rounded-lg px-3 py-2 border ${last.ok
          ? 'text-green-300 bg-green-500/10 border-green-500/30'
          : 'text-amber-300 bg-amber-500/10 border-amber-500/30'}`}>
          {last.ok
            ? t('backup.lastOk', { date: lastDate, copied: last.copied, unchanged: last.unchanged })
            : t('backup.lastErrors', { date: lastDate, n: last.errors.length })}
          {!last.ok && last.errors[0] && (
            <div className="mt-1 text-[11px] text-amber-200/80 break-all">{last.errors[0]}</div>
          )}
        </div>
      )}

      {notice && <p className="text-xs text-amber-400">{notice}</p>}
    </>
  );
}
