'use client';

import * as React from 'react';
import { api } from '@/lib/api';

export type Resource<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** True while a reload runs after data has already arrived once. */
  refreshing: boolean;
  reload: () => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<T | undefined>>;
};

/**
 * Loads one same-origin `/api/*` resource and keeps its loading, error and
 * data state. Pass `null` as the path to skip loading (for example until a
 * dependency is known). Responses must use the `{ success, data }` envelope.
 */
export function useResource<T>(path: string | null, deps: React.DependencyList = []): Resource<T> {
  const [data, setData] = React.useState<T | undefined>(undefined);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState<boolean>(path !== null);
  const [refreshing, setRefreshing] = React.useState(false);
  const hasData = React.useRef(false);
  const requestId = React.useRef(0);

  const load = React.useCallback(async () => {
    if (path === null) {
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    if (hasData.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await api.get<T>(path);
      if (id !== requestId.current) return;
      hasData.current = true;
      setData(result);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err);
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, refreshing, reload: load, setData };
}
