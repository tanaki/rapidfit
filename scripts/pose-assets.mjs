// Embarque le moteur MediaPipe (wasm) et le modèle de pose dans public/mediapipe
// pour que la détection de pose marche hors ligne. Appelé par vite.config.ts au
// démarrage de chaque build/dev : copie depuis node_modules, télécharge le modèle
// une seule fois (ignoré par git).
import { copyFile, mkdir, stat, writeFile } from 'fs/promises';
import path from 'path';

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task';
const WASM_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

const exists = p => stat(p).then(() => true, () => false);

export async function ensurePoseAssets(root = process.cwd()) {
  const out = path.join(root, 'public', 'mediapipe');
  await mkdir(path.join(out, 'wasm'), { recursive: true });
  const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
  for (const f of WASM_FILES) await copyFile(path.join(wasmSrc, f), path.join(out, 'wasm', f));

  const model = path.join(out, 'pose_landmarker_heavy.task');
  if (await exists(model)) return;
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Téléchargement du modèle de pose impossible (${res.status})`);
  await writeFile(model, Buffer.from(await res.arrayBuffer()));
}
