import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import type { MenuItem } from '../../types/menu';

export function useMenu() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await api.listMenuItems());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load the menu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { items, loading, error, reload };
}
