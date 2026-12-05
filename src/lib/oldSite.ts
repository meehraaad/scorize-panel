/**
 * The old Django site's address for a path. In production the panel has its own domain
 * (panel.scorize.com) and the old pages stay on the main one; elsewhere (build.scorize.com, local
 * dev) the panel is served under `/panel/` on the same origin.
 */
export function oldSiteUrl(
  path: string,
  where: Pick<Location, 'protocol' | 'hostname' | 'origin'> = location,
) {
  const origin = where.hostname.startsWith('panel.')
    ? `${where.protocol}//${where.hostname.slice('panel.'.length)}`
    : where.origin;
  return `${origin}${path}`;
}
