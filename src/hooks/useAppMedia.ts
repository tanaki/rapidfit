import { useState, useCallback, useRef, useEffect } from 'react';
import type { Capture, Recording, PaneSource } from '../types';
import { uid } from '../utils/uid';
import { saveRecordingToFile } from '../utils/saveFile';
import { processImportedVideo } from '../utils/importVideo';
import type { useSessions } from './useSessions';

interface Params {
  splitMode: boolean;
  activePaneIndex: 0 | 1;
  setPaneBSource: (s: PaneSource) => void;
  sessions: ReturnType<typeof useSessions>;
  persistRecording: (r: Recording) => void;
  removeRecording: (id: string) => void;
  onNavigateToSource?: (recordingId: string, time: number) => void;
}

// Au rechargement d'une session, l'id d'une capture = son nom de fichier
// (useSessions.loadSessionAssets) : on l'utilise dès la création pour que les
// renommages (mediaLabels, indexés par id) survivent au rechargement.
const captureId = (name: string, persisted: boolean) => (persisted ? name : uid());

const MEDIA_PANEL_KEY = 'rapidfit.showMediaPanel';

export function useAppMedia({
  splitMode, activePaneIndex, setPaneBSource, sessions, persistRecording, removeRecording, onNavigateToSource,
}: Params) {
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [activeRecording, setActiveRecording] = useState<Recording | null>(null);
  const [activeImage, setActiveImage] = useState<Capture | null>(null);
  const [captureLabels, setCaptureLabels] = useState<Record<string, string>>({});
  const [recordingLabels, setRecordingLabels] = useState<Record<string, string>>({});
  // Panneau Médias : on rouvre l'app dans l'état où on l'a laissée ;
  // fermé par défaut au tout premier lancement.
  const [showMediaPanel, setShowMediaPanel] = useState<boolean>(() => {
    try { return localStorage.getItem(MEDIA_PANEL_KEY) === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(MEDIA_PANEL_KEY, showMediaPanel ? '1' : '0'); } catch { /* stockage indisponible */ }
  }, [showMediaPanel]);

  // Keep a stable ref to avoid stale closures in handleImportFile
  const splitModeRef = useRef(splitMode);
  const activePaneRef = useRef(activePaneIndex);
  splitModeRef.current = splitMode;
  activePaneRef.current = activePaneIndex;

  // Chemin disque connu une fois l'écriture faite : sans lui, supprimer un média
  // créé pendant la session ne l'effaçait pas du disque (il revenait au rechargement).
  const setCaptureFilePath = useCallback((id: string, filePath?: string) => {
    if (filePath) setCaptures(prev => prev.map(c => (c.id === id ? { ...c, filePath } : c)));
  }, []);
  const setRecordingFilePath = useCallback((id: string, filePath?: string) => {
    if (filePath) setRecordings(prev => prev.map(r => (r.id === id ? { ...r, filePath } : r)));
  }, []);

  const handleCapture = useCallback((
    blob: Blob, name: string, paneLabel?: string,
    sourceInfo?: { recordingId?: string; frameTime: number },
  ) => {
    const url = URL.createObjectURL(blob);
    const cap: Capture = {
      id: captureId(name, !!sessions.activeSession), name, blob, url, createdAt: new Date(), paneLabel,
      sourceRecording: sourceInfo?.recordingId,
      sourceTime: sourceInfo?.frameTime,
    };
    setCaptures(prev => [cap, ...prev]);
    setShowMediaPanel(true);
    if (sessions.activeSession) {
      sessions.saveCapture(sessions.activeSession, blob, name, {
        sourceRecording: sourceInfo?.recordingId,
        sourceTime: sourceInfo?.frameTime,
      }).then(fp => setCaptureFilePath(cap.id, fp));
    }
  }, [sessions, setCaptureFilePath]);

  const handleDeleteCapture = useCallback((id: string) => {
    setCaptures(prev => {
      const cap = prev.find(c => c.id === id);
      if (cap) {
        URL.revokeObjectURL(cap.url);
        if (cap.filePath) {
          const api = (window as unknown as { electronAPI?: { sessionsDeleteCapture: (p: unknown) => Promise<void> } }).electronAPI;
          api?.sessionsDeleteCapture({ filePath: cap.filePath });
        }
      }
      return prev.filter(c => c.id !== id);
    });
  }, []);

  const handleDownloadCapture = useCallback((cap: Capture) => {
    const a = document.createElement('a');
    a.href = cap.url; a.download = cap.name; a.click();
  }, []);

  const handleSelectCapture = useCallback((cap: Capture) => {
    if (splitModeRef.current && activePaneRef.current === 1) {
      setPaneBSource({ type: 'image', capture: cap });
    } else {
      setActiveImage(cap);
      setActiveRecording(null);
    }
    // Navigate video to source frame if capture has source info
    if (cap.sourceRecording && cap.sourceTime != null) {
      onNavigateToSource?.(cap.sourceRecording, cap.sourceTime);
    }
  }, [setPaneBSource, onNavigateToSource]);

  const handleSelectRecording = useCallback((rec: Recording) => {
    if (splitModeRef.current && activePaneRef.current === 1) {
      setPaneBSource({ type: 'recording', recording: rec });
    } else {
      setActiveRecording(rec);
      setActiveImage(null);
    }
  }, [setPaneBSource]);

  const handleDeleteRecording = useCallback((id: string) => {
    setRecordings(prev => {
      const rec = prev.find(r => r.id === id);
      if (rec) {
        URL.revokeObjectURL(rec.url);
        if (rec.filePath) {
          const api = (window as unknown as { electronAPI?: { sessionsDeleteRecording: (p: unknown) => Promise<void> } }).electronAPI;
          api?.sessionsDeleteRecording({ filePath: rec.filePath });
        }
      }
      return prev.filter(r => r.id !== id);
    });
    setActiveRecording(r => (r?.id === id ? null : r));
    removeRecording(id);
  }, [removeRecording]);

  const handleDownloadRecording = useCallback((rec: Recording) => {
    saveRecordingToFile(rec);
  }, []);

  const handleImportFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isImage = /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (isImage) {
      const cap: Capture = { id: captureId(file.name, !!sessions.activeSession), name: file.name, blob: file, url, createdAt: new Date() };
      setCaptures(prev => [cap, ...prev]);
      if (sessions.activeSession) {
        sessions.saveCapture(sessions.activeSession, file, file.name).then(fp => setCaptureFilePath(cap.id, fp));
      }
      handleSelectCapture(cap);
    } else {
      const rec: Recording = { id: uid(), name: file.name, blob: file, url, createdAt: new Date(), duration: 0 };
      setRecordings(prev => [rec, ...prev]);
      handleSelectRecording(rec);

      // Background: probe metadata then persist
      processImportedVideo(file).then(({ duration }) => {
        setRecordings(prev => prev.map(r => r.id === rec.id ? { ...r, duration } : r));
        if (sessions.activeSession) {
          sessions.saveRecording(sessions.activeSession, file, file.name, duration)
            .then(fp => setRecordingFilePath(rec.id, fp));
        } else {
          persistRecording({ ...rec, duration });
        }
      });
    }
    e.target.value = '';
  }, [sessions, persistRecording, handleSelectCapture, handleSelectRecording, setCaptureFilePath, setRecordingFilePath]);

  const handleRenameCapture = useCallback((id: string, name: string) => {
    setCaptureLabels(prev => ({ ...prev, [id]: name }));
  }, []);

  const handleRenameRecording = useCallback((id: string, name: string) => {
    setRecordingLabels(prev => ({ ...prev, [id]: name }));
  }, []);

  return {
    captures, setCaptures,
    recordings, setRecordings,
    activeRecording, setActiveRecording,
    activeImage, setActiveImage,
    captureLabels, setCaptureLabels,
    recordingLabels, setRecordingLabels,
    showMediaPanel, setShowMediaPanel,
    handleCapture,
    handleDeleteCapture,
    handleDownloadCapture,
    handleSelectCapture,
    handleSelectRecording,
    handleDeleteRecording,
    handleDownloadRecording,
    handleImportFile,
    handleRenameCapture,
    handleRenameRecording,
    setRecordingFilePath,
  };
}
