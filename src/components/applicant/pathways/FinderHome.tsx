import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { finderOptionsQuery, lastCheckQuery } from '@/lib/applicant/pathways';
import { FinderBanner, type FinderBannerState } from './FinderBanner';
import { PathwayQuiz, savedProgress } from './PathwayQuiz';
import { FIELD_OCCUPATION } from './plan';

/**
 * The pathway finder's banner for where the person is (start, carry on, the last result), on the
 * home («مسیر») and on «مسیر مهاجرت»; its button opens the questions over the page, and closing
 * them comes back here.
 */
export function FinderHome() {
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
    <div className="w-full">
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
