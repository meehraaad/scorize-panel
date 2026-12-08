import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { redirect, useMatch } from 'react-router';
import { PathwayQuiz, savedProgress } from '@/components/applicant/pathways/PathwayQuiz';
import { FIELD_OCCUPATION } from '@/components/applicant/pathways/plan';
import { queryClient } from '@/lib/api/queryClient';
import { finderOptionsQuery, lastCheckQuery } from '@/lib/applicant/pathways';
import { loginHref, sessionQuery } from '@/lib/auth/session';
import i18n from '@/lib/i18n';
import { prefetchQueries, type PageHandle } from '@/lib/router/lazyPage';
import { FinderBanner, type FinderBannerState } from './FinderBanner';

/**
 * The pathway finder: in the applicant panel (`/pathways`, its menus around it), or alone
 * (`/finder`: the logo and the quiz, for links in ads, messages and the main site). One page for
 * both, so they share one chunk.
 */
export default function FinderPage() {
  return useMatch('/finder') ? <PathwayQuiz host="page" /> : <PanelFinder />;
}

/**
 * «مسیر مهاجرت» in the panel: the banner for where the person is (start, carry on, the last
 * result); its button opens the questions over the page, and closing them comes back here.
 */
function PanelFinder() {
  const { data: options } = useSuspenseQuery(finderOptionsQuery);
  const { data: last } = useSuspenseQuery(lastCheckQuery);
  const [open, setOpen] = useState<'begin' | 'results' | null>(null);
  // Read again each time the questions close: the answers kept on this device move on.
  const never = options.field_groups?.length ? [] : [FIELD_OCCUPATION];
  const kept = open ? null : savedProgress(options.pathways, never);
  const countries = [
    ...new Map(options.pathways.map((pathway) => [pathway.country.id, pathway.country])).values(),
  ];
  const state: FinderBannerState = kept
    ? { kind: 'partial', percent: kept.percent, ready: kept.ready[0] }
    : last
      ? { kind: 'done', check: last }
      : { kind: 'start', countries };
  return (
    <div className="mx-auto w-full max-w-6xl">
      <FinderBanner state={state} onOpen={setOpen} />
      {open && (
        <PathwayQuiz
          host="panel"
          begin={open === 'begin'}
          shown={open === 'results' && last ? last : undefined}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * `/finder`'s route, loaded with this page so the first load only knows its path. Signed out, the
 * login comes first and brings the person back; the questions start with the page's code.
 */
export const alone = {
  loader: async () => {
    const user = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
    if (!user) return redirect(loginHref('/finder'));
    prefetchQueries([finderOptionsQuery]);
    await i18n.loadNamespaces(['pathways']);
    return null;
  },
  Component: FinderPage,
  handle: { skeleton: 'form' } satisfies PageHandle,
};
