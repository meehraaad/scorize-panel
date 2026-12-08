import { useSuspenseQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { consultationsQuery, recentSession, splitSessions } from '@/lib/applicant/consultations';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { backgroundQuery, startQuery } from '@/lib/applicant/journey';
import { useUser } from '@/lib/auth/session';
import { PathwaysCard } from '@/components/applicant/pathways/PathwaysCard';
import { TurkeyCard } from '../TurkeyCard';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { SessionsCard } from '../SessionsCard';
import { AfterSessionCard } from './AfterSessionCard';
import { TalkCard } from './CallTimeCard';
import { PastSessionCard } from './PastSessionCard';
import { ConsultantCard } from './PeopleCards';
import { SessionCard } from './SessionCard';
import { SessionTopics } from './SessionTopics';
import { StartPaths } from './StartPaths';

/**
 * Home of an account without a contract: a journey toward one. Every block is a step that brings
 * a seller's call closer (docs/backend-changes.md H59, H60, H63, H64). Moments, one page:
 * - first visit: the pathway finder leads (where they could go, and their chance of admission
 *   there), then a call at a time they pick, then the ways to start
 * - nothing booked: the consultation card leads, then the ways to start
 * - a booked consultation: the session (countdown, calendar, what to fill before it), then what
 *   it covers (desktop only)
 * - after a session (within a month): what the consultant wrote, the next step and a short survey
 * - long after a session: a short card about it, then the ways to start
 * With more than one session, every session follows the first block (the consultations page's
 * place: "مشاوره در صفحه اصلی پنل" canvas).
 * The finder's banner (start, carry on, the last result) follows the first block on every moment
 * and leads the first visit. Their own seller closes every moment but the first. The finder opens
 * over the home.
 * Design: "Scorize New User Dashboard v2" canvas (Main, FirstVisit, UpcomingConsult).
 */
export function NewUserHome({ access }: { access: ApplicantAccess }) {
  const { t } = useTranslation('home');
  const user = useUser();
  const { data: background } = useSuspenseQuery(backgroundQuery);
  const { data: sessions } = useSuspenseQuery(consultationsQuery);
  const { data: offers } = useSuspenseQuery(startQuery);
  const { upcoming, past } = splitSessions(sessions.results);
  const next = upcoming[0];
  // The last session, while it is recent: the survey about it (or the thanks for it) leads.
  const held = recentSession(sessions.results);
  const consulted = sessions.results.length > 0;
  // Nothing booked yet.
  const firstVisit = !consulted;

  const quiz = ON_SERVER.pathwayFinder ? <PathwaysCard key="quiz" /> : null;
  const paths = <StartPaths key="paths" access={access} offers={offers} />;
  const people = [
    offers.consultant && (
      <ConsultantCard key="consultant" consultant={offers.consultant} access={access} />
    ),
  ];

  const history = <SessionsCard key="sessions" />;

  let blocks: ReactNode[];
  if (next)
    blocks = [
      <SessionCard
        key="session"
        session={next}
        backgroundComplete={background.complete}
        access={access}
      />,
      quiz,
      past.length > 0 ? history : <SessionTopics key="topics" />,
      paths,
      ...people,
    ];
  else if (held)
    blocks = [
      <AfterSessionCard key="after" session={held} access={access} />,
      quiz,
      history,
      paths,
      ...people,
    ];
  else if (past[0])
    blocks = [
      <PastSessionCard key="past" session={past[0]} access={access} />,
      quiz,
      history,
      paths,
      ...people,
    ];
  else if (firstVisit)
    blocks = [quiz, <TalkCard key="call" access={access} offers={offers} />, paths];
  // Nothing booked yet: the consultation card leads.
  else blocks = [<TalkCard key="call" access={access} offers={offers} />, quiz, paths, ...people];

  return (
    <PageStack spacing="wide">
      <PageHeader
        title={
          user.first_name ? t('guest.title', { name: user.first_name }) : t('guest.titleNoName')
        }
        subtitle={t(!consulted && !next ? 'guest.estimate.text' : 'guest.journey')}
      />
      {ON_SERVER.turkey && access.turkey && <TurkeyCard step={access.turkey} />}
      {blocks}
    </PageStack>
  );
}
