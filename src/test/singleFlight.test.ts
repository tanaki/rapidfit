import { describe, it, expect, vi } from 'vitest';
import { singleFlight } from '../../electron/singleFlight';

describe('singleFlight (vérification de mise à jour Mac)', () => {
  it('un check lancé pendant un téléchargement ne relance pas de téléchargement', async () => {
    let finish!: () => void;
    const task = vi.fn(() => new Promise<void>(r => { finish = r; }));
    const onJoin = vi.fn();
    const check = singleFlight(task, onJoin);

    const first = check();
    const second = check(); // ex. démarrage + bouton « Vérifier » dans l'Aide
    expect(task).toHaveBeenCalledTimes(1);
    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);

    finish();
    await first;
    check(); // check suivant (24 h plus tard) : relancé normalement
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('libère le verrou même si la tâche échoue', async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(undefined);
    const check = singleFlight(task, () => {});
    await expect(check()).rejects.toThrow('réseau');
    await check();
    expect(task).toHaveBeenCalledTimes(2);
  });
});
