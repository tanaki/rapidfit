import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tool } from '../types';

export const COLORS = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#ffffff',
];

interface Props {
  tool: Tool;
  color: string;
  onTool: (t: Tool) => void;
  onColor: (c: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  skeletonFacing: 'left' | 'right';
  onSkeletonFacing: (f: 'left' | 'right') => void;
  /** Analyse auto des cotes (IA) ; `autoCotesProgress` 0..1 pendant l'analyse, null sinon. */
  onAutoCotes?: () => void;
  autoCotesProgress?: number | null;
}

// Cycliste articulé de profil (sans roues) — outil squelette et bouton IA.
const CyclistPaths = () => (
  <>
    <circle cx="16" cy="3.2" r="1.8" />
    <path d="M14.2 5.8 L6.5 10.5 L10.5 15.5 L9 21.5 M14.2 5.8 L18 10 L20 11.5" />
    <g fill="currentColor" stroke="none">
      <circle cx="14.2" cy="5.8" r="1.1" /><circle cx="6.5" cy="10.5" r="1.1" />
      <circle cx="10.5" cy="15.5" r="1.1" /><circle cx="18" cy="10" r="1.1" />
    </g>
  </>
);

export function Toolbar({
  tool, color,
  onTool, onColor,
  onUndo, onRedo, canUndo, canRedo,
  skeletonFacing, onSkeletonFacing, onAutoCotes, autoCotesProgress = null,
}: Props) {
  const { t } = useTranslation();

  const TOOLS: { id: Tool; icon: ReactNode; label: string }[] = [
    { id: 'pan',    icon: '✋', label: t('toolbar.pan') },
    { id: 'select', icon: '⊙', label: t('toolbar.select') },
    { id: 'line',   icon: '╱', label: t('toolbar.line') },
    { id: 'angle',  icon: '∠', label: t('toolbar.angle') },
    {
      id: 'h-angle',
      label: t('toolbar.h_angle', 'Angle / Horiz.'),
      icon: <span className="flex items-end leading-none gap-[1px]">
        <span className="text-lg">∠</span>
        <span className="text-[9px] font-bold mb-[2px]">H</span>
      </span>,
    },
    {
      id: 'v-angle',
      label: t('toolbar.v_angle', 'Angle / Vert.'),
      icon: <span className="flex items-end leading-none gap-[1px]">
        <span className="text-lg">∠</span>
        <span className="text-[9px] font-bold mb-[2px]">V</span>
      </span>,
    },
    {
      id: 'skeleton',
      label: t('toolbar.skeleton', 'Squelette cycliste'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <CyclistPaths />
        </svg>
      ),
    },
    {
      id: 'trajectory',
      label: t('toolbar.trajectory', 'Tracer une trajectoire'),
      icon: (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="14" cy="4" r="2" stroke="currentColor" strokeWidth="1.3"/>
          <path d="M4 14 Q5 8 9 7 Q13 6 12 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none" strokeDasharray="2 1.5"/>
          <circle cx="4" cy="14" r="1.5" fill="currentColor"/>
        </svg>
      ),
    },
  ];

  return (
    <aside className="flex flex-col gap-2 p-2 bg-[#13131f] border-r border-[#22223b] w-14 items-center overflow-y-auto overflow-x-hidden">
      <div className="flex flex-col gap-1 w-full">
        {TOOLS.map(toolItem => (
          <button
            key={toolItem.id}
            title={toolItem.label}
            onClick={() => onTool(toolItem.id)}
            className={`w-10 h-10 rounded-lg text-lg flex items-center justify-center transition-colors
              ${tool === toolItem.id
                ? 'bg-indigo-600 text-white'
                : 'bg-[#22223b] text-slate-300 hover:bg-[#2d2d48]'
              }`}
          >
            {toolItem.icon}
          </button>
        ))}
      </div>

      {tool === 'skeleton' && (
        <>
          <div className="w-8 border-t border-[#22223b]" />
          <div className="flex flex-col gap-1 w-full items-center" title={t('toolbar.skeletonFacing', 'Sens du cycliste')}>
            <button
              onClick={() => onSkeletonFacing('right')}
              className={`w-10 h-8 rounded-lg text-base flex items-center justify-center transition-colors ${
                skeletonFacing === 'right' ? 'bg-indigo-600 text-white' : 'bg-[#22223b] text-slate-400 hover:bg-[#2d2d48]'
              }`}
              title={t('toolbar.skeletonRight', 'Cycliste vers la droite')}
            >→</button>
            <button
              onClick={() => onSkeletonFacing('left')}
              className={`w-10 h-8 rounded-lg text-base flex items-center justify-center transition-colors ${
                skeletonFacing === 'left' ? 'bg-indigo-600 text-white' : 'bg-[#22223b] text-slate-400 hover:bg-[#2d2d48]'
              }`}
              title={t('toolbar.skeletonLeft', 'Cycliste vers la gauche')}
            >←</button>
          </div>
        </>
      )}

      {onAutoCotes && (
        <>
          <div className="w-8 border-t border-[#22223b]" />
          <button
            onClick={onAutoCotes}
            disabled={autoCotesProgress !== null}
            title={t('toolbar.autoCotes')}
            aria-label={t('toolbar.autoCotes')}
            className="w-10 h-10 rounded-lg bg-[#22223b] text-slate-300 hover:bg-[#2d2d48] disabled:cursor-wait flex items-center justify-center"
          >
            {autoCotesProgress !== null ? (
              <span className="text-[10px] font-mono text-amber-300">{Math.round(autoCotesProgress * 100)}%</span>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <CyclistPaths />
                {/* Étoile magique */}
                <path d="M4 0.8 L5 3 L7.2 4 L5 5 L4 7.2 L3 5 L0.8 4 L3 3 Z" fill="#fbbf24" stroke="none" />
              </svg>
            )}
          </button>
        </>
      )}

      <div className="w-8 border-t border-[#22223b]" />

      <button title={t('toolbar.undo')} onClick={onUndo} disabled={!canUndo}
        className="w-10 h-10 rounded-lg bg-[#22223b] text-slate-300 hover:bg-[#2d2d48] disabled:opacity-30 text-sm">↩</button>
      <button title={t('toolbar.redo')} onClick={onRedo} disabled={!canRedo}
        className="w-10 h-10 rounded-lg bg-[#22223b] text-slate-300 hover:bg-[#2d2d48] disabled:opacity-30 text-sm">↪</button>

      <div className="w-8 border-t border-[#22223b]" />

      <div className="grid grid-cols-3 gap-[2px] w-full px-1">
        {COLORS.map(c => (
          <button
            key={c}
            onClick={() => onColor(c)}
            title={c}
            style={{ background: c }}
            className={`w-[10px] h-[10px] rounded-sm justify-self-center transition-transform hover:scale-125 ${
              color === c ? 'ring-1 ring-white scale-125' : ''
            }`}
          />
        ))}
      </div>
    </aside>
  );
}
