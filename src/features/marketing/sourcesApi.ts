import { sourcesListQuery, type SourcesEndpoint } from '@/lib/leads/sources';
import { MARKETING_API, MARKETING_KEY } from './api';

/**
 * Lead sources (Django `api/marketing/v1/sources.py`), kept with the shared editor
 * (`components/leads/LeadSourcesEditor`, the same as the sales manager's settings). Uploads:
 * `leads/import/` (the sales manager's CSV upload; the leads go to the sales queue).
 */
export const SOURCES_KEY = [...MARKETING_KEY, 'sources'] as const;
export const MARKETING_SOURCES: SourcesEndpoint = {
  base: `${MARKETING_API}/sources`,
  key: SOURCES_KEY,
};
export const LEADS_IMPORT_API = `${MARKETING_API}/leads/import`;

export const sourcesQuery = sourcesListQuery(MARKETING_SOURCES);
