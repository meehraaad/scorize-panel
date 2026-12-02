/** The supervisor panel's pages and where the executive panel shows the same. */
const MOVED: Record<string, string> = {
  '': '/executive/today',
  files: '/executive/customers',
  tickets: '/executive/tickets',
  services: '/executive/services',
  board: '/executive/board',
  reports: '/executive/reports',
};

/**
 * `/supervisor/<page>` → the executive panel's page, keeping the query (the case list's stage
 * filter). Case files, tasks and the manager's pages keep their own redirects.
 */
export function movedToExecutive(url: URL): string | null {
  const rest = url.pathname.split('/supervisor')[1]?.replace(/^\/|\/$/g, '') ?? '';
  const target = MOVED[rest];
  return target === undefined ? null : `${target}${url.search}`;
}
