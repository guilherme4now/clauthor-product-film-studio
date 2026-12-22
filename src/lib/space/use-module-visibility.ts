import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getModuleVisibility } from './module-visibility.functions';
import { defaultModuleVisibility } from './module-visibility';

const HIDDEN_MODULES = defaultModuleVisibility(false);
export const MODULE_VISIBILITY_KEY = ['workspace-module-visibility'] as const;
export function useModuleVisibility() {
  const load = useServerFn(getModuleVisibility);
  const query = useQuery({ queryKey: MODULE_VISIBILITY_KEY, queryFn: () => load(), staleTime: 10_000, refetchInterval: 30_000, refetchOnWindowFocus: true });
  // On an unavailable configuration, hide optional modules rather than reveal a hidden module.
  return { ...query, flags: query.isError ? HIDDEN_MODULES : query.data ?? HIDDEN_MODULES };
}
