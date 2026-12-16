/** Une seule exécution de `task` à la fois : un appel pendant qu'elle tourne ne la
 *  relance pas, il appelle `onJoin` (pour rejouer l'état courant) et partage la même promesse. */
export function singleFlight(task: () => Promise<void>, onJoin: () => void): () => Promise<void> {
  let inFlight: Promise<void> | null = null;
  return () => {
    if (inFlight) { onJoin(); return inFlight; }
    inFlight = task().finally(() => { inFlight = null; });
    return inFlight;
  };
}
