import { useAppStore } from '../stores/app';
import { useDebouncedValue } from './useDebouncedValue';
import { searchDebounceMs } from './useIntelligentSearch';
import { useJourneyResource } from '../features/child-journey/useJourneyResource';
import type { JourneyOverview } from '../features/child-journey/types';

/** Names stay in transient component state and POST bodies; only the server matches them. */
export function useChildSearch(query: string) {
  const session = useAppStore((state) => state.session);
  const enabled =
    session?.authority === 'server' &&
    ['social', 'psychologist', 'educator'].includes(session.role);
  const value = enabled && query.trim().length <= 200 ? query.trim() : '';
  const debounced = useDebouncedValue(value, searchDebounceMs);
  const { data, error } = useJourneyResource<Pick<JourneyOverview, 'children'>>(
    value && value === debounced ? '/journeys/assigned/search' : null,
    JSON.stringify({ q: value }),
  );
  return {
    children: data?.children ?? [],
    pending: Boolean(value && !data && !error),
    error,
  };
}
