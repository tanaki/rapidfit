import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useEscapeKey } from '../hooks/useEscapeKey';
import type { VideoConfig, CompanySettings } from '../types';
import { RESOLUTIONS, FRAMERATES } from '../types';
import { recommendedBitrate } from '../utils/videoConfig';

interface Props {
  config: VideoConfig;
  onChange: (c: VideoConfig) => void;
  onClose: () => void;
  devices: MediaDeviceInfo[];
  /** Changer de mode rouvre la caméra : interdit pendant un enregistrement. */
  isRecording?: boolean;
  company: CompanySettings;
  onCompany: (s: CompanySettings) => void;
}

type Tab = 'video' | 'company' | 'interface';

export function SettingsModal({ config, onChange, onClose, devices, isRecording = false, company, onCompany }: Props) {
  const { t, i18n } = useTranslation();
  useEscapeKey(onClose);
  const [tab, setTab] = useState<Tab>('video');
  const [local, setLocal] = useState<VideoConfig>(config);
  const [comp, setComp] = useState<CompanySettings>(company);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const update = (partial: Partial<VideoConfig>) => setLocal(prev => ({ ...prev, ...partial }));
  // Changer de résolution/fps recale le débit sur la valeur conseillée (ajustable ensuite).
  const updateMode = (partial: Pick<VideoConfig, 'width' | 'height' | 'frameRate'>) => setLocal(prev => {
    const next = { ...prev, ...partial };
    return { ...next, videoBitrate: recommendedBitrate(next.width, next.height, next.frameRate) };
  });
  const lockedTitle = isRecording ? t('settings.lockedWhileRecording') : undefined;
  const updateComp = (partial: Partial<CompanySettings>) => setComp(prev => ({ ...prev, ...partial }));

  const changeLang = (lang: string) => {
    i18n.changeLanguage(lang);
    localStorage.setItem('lang', lang);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxW = 300; const maxH = 100;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      updateComp({ logoDataUrl: canvas.toDataURL('image/png') });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleApply = () => {
    onChange(local);
    onCompany(comp);
    onClose();
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'video',     label: t('settings.tabVideo') },
    { id: 'company',   label: t('settings.tabCompany') },
    { id: 'interface', label: t('settings.tabInterface') },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[1000]"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#13131f] border border-[#22223b] rounded-xl p-6 w-[560px] max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-slate-100">{t('settings.title')}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
        </div>

        {/* ── Onglets ── */}
        <div className="flex gap-1 bg-[#0e0e1a] rounded-lg p-1 mb-5">
          {tabs.map(({ id, label }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
                tab === id ? 'bg-[#22223b] text-slate-100' : 'text-slate-500 hover:text-slate-300'
              }`}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto flex-1">

          {/* ── Onglet Vidéo ── */}
          {tab === 'video' && <>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.camera')}</span>
              <select value={local.deviceId} onChange={e => update({ deviceId: e.target.value })}
                className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none">
                <option value="">{t('settings.defaultCamera')}</option>
                {devices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `${t('settings.camera')} ${d.deviceId.slice(0, 8)}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.resolution')}</span>
              <select
                value={Object.entries(RESOLUTIONS).find(([, v]) => v.width === local.width)?.[0] || '720p'}
                onChange={e => { const r = RESOLUTIONS[e.target.value]; if (r) updateMode({ width: r.width, height: r.height, frameRate: local.frameRate }); }}
                disabled={isRecording} title={lockedTitle}
                className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none disabled:opacity-50">
                {Object.entries(RESOLUTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.framerate')}</span>
              <div className="flex gap-2">
                {FRAMERATES.map(fps => (
                  <button key={fps} onClick={() => updateMode({ width: local.width, height: local.height, frameRate: fps })}
                    disabled={isRecording} title={lockedTitle}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
                      local.frameRate === fps ? 'bg-indigo-600 text-white' : 'bg-[#22223b] text-slate-300 hover:bg-[#2d2d48]'
                    }`}>
                    {fps} fps
                  </button>
                ))}
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.bitrate', { n: local.videoBitrate })}</span>
              <input type="range" min={500} max={50000} step={500} value={local.videoBitrate}
                onChange={e => update({ videoBitrate: Number(e.target.value) })}
                className="accent-indigo-500" />
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>{t('settings.bitrateMin')}</span><span>{t('settings.bitrateMax')}</span>
              </div>
            </label>
          </>}

          {/* ── Onglet Entreprise ── */}
          {tab === 'company' && <>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.companyName')}</span>
              <input value={comp.name} onChange={e => updateComp({ name: e.target.value })}
                placeholder={t('settings.companyNamePlaceholder')}
                className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none focus:border-indigo-500" />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.companySubtitle')}</span>
              <input value={comp.subtitle} onChange={e => updateComp({ subtitle: e.target.value })}
                placeholder={t('settings.companySubtitlePlaceholder')}
                className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none focus:border-indigo-500" />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm text-slate-400">{t('settings.companyEmail')}</span>
                <input type="email" value={comp.email} onChange={e => updateComp({ email: e.target.value })}
                  placeholder="contact@monentreprise.fr"
                  className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none focus:border-indigo-500" />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-sm text-slate-400">{t('settings.companyPhone')}</span>
                <input type="tel" value={comp.phone} onChange={e => updateComp({ phone: e.target.value })}
                  placeholder="+33 6 00 00 00 00"
                  className="bg-[#22223b] text-slate-200 text-sm rounded-lg px-3 py-2 border border-[#3d3d5c] outline-none focus:border-indigo-500" />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm text-slate-400">{t('settings.companyLogo')}</span>
              <div className="flex items-center gap-3">
                {comp.logoDataUrl ? (
                  <img src={comp.logoDataUrl} alt="logo"
                    className="h-10 max-w-[140px] object-contain bg-white/5 rounded p-1 border border-[#3d3d5c]" />
                ) : (
                  <div className="h-10 w-28 rounded bg-[#22223b] border border-dashed border-[#3d3d5c] flex items-center justify-center">
                    <span className="text-[10px] text-slate-600">{t('settings.companyLogoEmpty')}</span>
                  </div>
                )}
                <button onClick={() => logoInputRef.current?.click()}
                  className="text-xs px-3 py-1.5 bg-[#22223b] hover:bg-[#2d2d48] text-slate-300 rounded-lg border border-[#3d3d5c] transition-colors">
                  {t('settings.companyLogoPick')}
                </button>
                {comp.logoDataUrl && (
                  <button onClick={() => updateComp({ logoDataUrl: '' })}
                    className="text-xs text-red-400 hover:text-red-300">✕</button>
                )}
              </div>
              <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
            </div>
          </>}

          {/* ── Onglet Interface ── */}
          {tab === 'interface' && <>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-slate-400">{t('settings.language')}</span>
              <div className="flex gap-2">
                {(['fr', 'en'] as const).map(lang => (
                  <button key={lang} onClick={() => changeLang(lang)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      i18n.language === lang ? 'bg-indigo-600 text-white' : 'bg-[#22223b] text-slate-300 hover:bg-[#2d2d48]'
                    }`}>
                    {lang === 'fr' ? '🇫🇷 Français' : '🇬🇧 English'}
                  </button>
                ))}
              </div>
            </label>
          </>}

        </div>

        <button onClick={handleApply}
          className="mt-6 w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-medium transition-colors shrink-0">
          {t('settings.apply')}
        </button>
      </div>
    </div>
  );
}
