/**
 * Single-shot pose detection using MediaPipe PoseLandmarker.
 *
 * Runs once on a video frame (IMAGE mode, heavy model for best accuracy)
 * and returns RapidFit skeleton joint positions. Caches the PoseLandmarker
 * instance across calls for instant subsequent detections.
 */

import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { getAppAssetUrl } from './reportPdf';
import { landmarksToSkeleton, type NormalizedLandmark } from './poseMapping';
import type { Point, SkeletonKey } from '../types';

let visionPromise: Promise<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>> | null = null;
let landmarker: PoseLandmarker | null = null;
let landmarkerPromise: Promise<PoseLandmarker> | null = null;

/** Modèle et wasm embarqués dans l'app (public/mediapipe) → détection hors ligne. */
async function assetBase(): Promise<string> {
  // Electron packagé (file://) : fetch impossible, on passe par le serveur de fichiers local.
  if (window.location.protocol === 'file:') return getAppAssetUrl('mediapipe');
  return `${window.location.origin}${import.meta.env.BASE_URL}mediapipe`;
}

async function getVision() {
  if (!visionPromise) {
    visionPromise = assetBase().then(base => FilesetResolver.forVisionTasks(`${base}/wasm`));
  }
  return visionPromise;
}

async function getLandmarker(): Promise<PoseLandmarker> {
  if (landmarker) return landmarker;
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const vision = await getVision();
    const lm = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: `${await assetBase()}/pose_landmarker_heavy.task`, delegate: 'GPU' },
      runningMode: 'IMAGE',
      numPoses: 1,
      minPoseDetectionConfidence: 0.3,
    });
    landmarker = lm;
    return lm;
  })();
  // Un échec (GPU, fichier manquant) ne doit pas bloquer les essais suivants.
  landmarkerPromise.catch(() => { landmarkerPromise = null; visionPromise = null; });
  return landmarkerPromise;
}

/** Charge le modèle en tâche de fond au démarrage pour que le 1er clic soit instantané. */
export function preloadPoseModel(): void {
  getLandmarker().catch(() => { /* réessayé au premier clic */ });
}

export interface DetectPoseResult {
  points: Record<SkeletonKey, Point>;
  side: 'left' | 'right';
}

/**
 * Run a single pose detection on the current video frame or image.
 * Returns skeleton joint positions in video-native pixel coordinates,
 * or null if no pose is detected.
 */
export async function detectPose(
  media: HTMLVideoElement | HTMLImageElement,
): Promise<DetectPoseResult | null> {
  const w = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const h = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!w || !h) return null;
  const lm = await getLandmarker();
  const result = lm.detect(media);
  if (!result.landmarks || result.landmarks.length === 0) return null;
  const landmarks = result.landmarks[0] as NormalizedLandmark[];
  return landmarksToSkeleton(landmarks, w, h, 'auto');
}
