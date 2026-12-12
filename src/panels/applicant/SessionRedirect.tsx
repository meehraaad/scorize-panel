import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { accessQuery } from '@/lib/applicant/access';
import { sessionHref } from '@/lib/applicant/consultations';
import { idParam } from '@/lib/router/lazyPage';

/** An old session link (`/consultations/41`, sent by SMS) opens that session over the home. */
export function SessionRedirect() {
  const id = idParam(useParams().id);
  return <Navigate to={id === null ? '/' : sessionHref(id)} replace />;
}

/** A campaign's form (the to-do's link): the background form, back to the campaign once complete. */
export function CampaignFormRedirect() {
  const slug = useParams().slug ?? '';
  return (
    <Navigate
      to={`/background?then=${encodeURIComponent(`/campaigns/${encodeURIComponent(slug)}`)}`}
      replace
    />
  );
}

/**
 * The «پرونده» tab opens its first part: the contract without one or while it waits (review, signature,
 * payment), the documents once it is active. Nothing renders until access is known (the panel's frame loads it first).
 */
export function CaseRedirect() {
  const state = useQuery(accessQuery).data?.state;
  if (!state) return null;
  return (
    <Navigate to={state === 'guest' || state === 'pending' ? '/contract' : '/documents'} replace />
  );
}
