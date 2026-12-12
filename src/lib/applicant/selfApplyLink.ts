import { ON_SERVER } from './onServer';

/**
 * Where a self-apply link goes: the PhD mentorship landing (/services/self-apply) once its Django
 * endpoints are live, else the link's old place (the contract tab, the academy).
 */
export const selfApplyHref = (fallback: string) =>
  ON_SERVER.selfApplyLanding ? '/services/self-apply' : fallback;
