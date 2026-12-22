import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyPlan, parsePlan, type Plan } from '../domain/plan';

/** The shopper's plan for one event, saved on this phone after every change. */
export function usePlan(eventId: string) {
  const key = `plan.${eventId}`;
  const latest = useRef<Plan>(emptyPlan);
  const [plan, setPlan] = useState<Plan>(emptyPlan);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let current = true;
    AsyncStorage.getItem(key)
      .catch(() => null)
      .then((json) => {
        if (!current) return;
        latest.current = parsePlan(json);
        setPlan(latest.current);
        setReady(true);
      });
    return () => {
      current = false;
    };
  }, [key]);

  const update = useCallback(
    (change: (plan: Plan) => Plan) => {
      latest.current = change(latest.current);
      setPlan(latest.current);
      AsyncStorage.setItem(key, JSON.stringify(latest.current)).then(
        () => setSaveFailed(false),
        () => setSaveFailed(true),
      );
    },
    [key],
  );

  return { plan, update, ready, saveFailed };
}
