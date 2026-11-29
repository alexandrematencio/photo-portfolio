import { useCallback, useEffect, useMemo, useState } from 'react';
import { useClient } from 'sanity';
import { parseOpsStatus } from './opsModel';
import type { ParseResult } from './types';

// Repli §8 (2026-11-29) : le plan Sanity n'offre pas de dataset privé, le brouillon vit donc dans « production ».
export const OPS_DATASET = 'production';
export const OPS_DOC_ID = 'drafts.ops-status';
const REFRESH_MS = 60_000;

/**
 * Lit le relevé (§6.2) : au montage, puis toutes les 60 s quand l'onglet est visible,
 * et au retour sur l'onglet. Le dernier relevé reste affiché pendant une relecture.
 */
export function useOpsStatus(): {
  result: ParseResult | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
} {
  const base = useClient({ apiVersion: '2026-01-01' });
  // perspective « raw » : le document est un brouillon (drafts.*).
  const client = useMemo(
    () => base.withConfig({ dataset: OPS_DATASET, perspective: 'raw', useCdn: false }),
    [base],
  );
  const [result, setResult] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await client.fetch(`*[_id == $id][0]`, { id: OPS_DOC_ID });
      setResult(parseOpsStatus(raw));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Studio : lecture au montage
    load();
    const tick = () => {
      if (document.visibilityState === 'visible') load();
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [load]);

  return { result, error, loading, refresh: load };
}

/** Horloge locale : recalcule « il y a N min » sans relire le document. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Vrai sous 600 px de large : la matrice devient une pile de cartes. */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 599px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}
