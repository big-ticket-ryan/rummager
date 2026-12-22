import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bundle } from '../data';
import { type Draft, type LiveSale, mergeSales } from '../domain/listing';
import { live, sellerUid } from '../live/firebase';
import { AddressTaken, postSale, takeDownSale, watchSales } from '../live/sales';

type LiveSales = Record<string, LiveSale>;

const TIMEOUT_MS = 20_000;

/** The sentence to show a seller when posting fails. */
export function whyNot(error: unknown): string {
  if (error instanceof AddressTaken) return 'Someone else has already posted a sale at this address.';
  const code = (error as { code?: string } | null)?.code ?? '';
  if (code === 'permission-denied') return "This event isn't taking changes right now.";
  return "Couldn't reach the sale list. Check your signal and try again. What you typed is still here.";
}

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Every sale to show: the list that ships with the app, plus what sellers have posted since. */
export function useSales() {
  const { event, sales: listed } = bundle;
  const key = `sales.${event.id}`;
  const latest = useRef<LiveSales>({});
  const [changes, setChanges] = useState<LiveSales>({});
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    const { auth, db } = live;
    let stopWatching = () => {};
    let current = true;
    const stopAuth = auth.onAuthStateChanged((user) => setUid(user?.uid ?? null));
    AsyncStorage.getItem(key)
      .then((json) => (json ? (JSON.parse(json) as LiveSales) : {}))
      .catch(() => ({}) as LiveSales)
      .then((saved) => {
        if (!current) return;
        latest.current = saved;
        setChanges(saved);
        const since = Math.max(0, ...Object.values(saved).map((s) => s.updatedAt));
        stopWatching = watchSales(db, event.id, since, (changed) => {
          latest.current = { ...latest.current, ...Object.fromEntries(changed.map((s) => [s.id, s])) };
          setChanges(latest.current);
          // If this fails the sales are only downloaded again next time.
          AsyncStorage.setItem(key, JSON.stringify(latest.current)).catch(() => {});
        }, (error) => console.warn('Live sales stopped', error));
      });
    return () => {
      current = false;
      stopAuth();
      stopWatching();
    };
  }, [event.id, key]);

  const sales = useMemo(() => mergeSales(listed, changes), [listed, changes]);

  const post = useCallback(async (draft: Draft) => {
    if (!live) throw new Error('No backend');
    // Includes sales that were taken down, so posting there again reuses the same listing.
    const known = Object.values({ ...Object.fromEntries(listed.map((s) => [s.id, s])), ...latest.current });
    return inTime(sellerUid(live).then((seller) => postSale(live!.db, seller, bundle, known, draft)));
  }, [listed]);

  const takeDown = useCallback(async (saleId: string) => {
    if (!live) throw new Error('No backend');
    return inTime(sellerUid(live).then((seller) => takeDownSale(live!.db, seller, saleId)));
  }, []);

  return { sales, uid, canPost: live !== null, post, takeDown };
}

export type SalesState = ReturnType<typeof useSales>;
