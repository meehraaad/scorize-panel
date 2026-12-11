import { useState } from 'react';
import { BookingDialog } from '@/components/applicant/booking/BookingDialog';
import type { BookingInitial } from '@/lib/applicant/booking';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PageStack } from '@/components/ui/PageColumns';
import { consultationsQuery, recentSession, splitSessions } from '@/lib/applicant/consultations';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { useUser } from '@/lib/auth/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PathwaysCard, PathwaysDetails } from '@/components/applicant/pathways/PathwaysCard';
import consultPicture from '@/assets/home/stories/consult.webp';
import finderPicture from '@/assets/home/stories/finder.webp';
import selfApplyPicture from '@/assets/home/stories/selfapply.webp';
import turkeyPicture from '@/assets/home/stories/turkey.webp';
import { HomeSlider } from '../HomeSlider';
import { ConsultBanner, SelfApplyBanner, TurkeyBanner } from '../PhoneBanners';
import { ConsultDetails } from '../stories/ConsultDetails';
import { SelfApplyDetails, TurkeyDetails } from '../stories/StoryDetails';
import { ON_SERVER } from '@/lib/applicant/onServer';

/**
 * Home of an account without a contract: only the stories (the pathway finder, a consultation,
 * self-apply, Turkey), each a banner and, under it, more of what it offers. Phones: one story fills
 * the screen down to the bottom tabs; wide screens: the current story in the middle, its neighbours
 * smaller and faded on each side.
 */
// `access`: kept for the call request, still to come.
export function NewUserHome(_props: { access: ApplicantAccess }) {
  const [booking, setBooking] = useState<BookingInitial | null>(null);
  const { t } = useTranslation('home');
  const user = useUser();
  const { data: sessions } = useSuspenseQuery(consultationsQuery);
  const { upcoming } = splitSessions(sessions.results);
  const next = upcoming[0];
  // The last session, while it is recent.
  const held = recentSession(sessions.results);
  const quiz = ON_SERVER.pathwayFinder ? <PathwaysCard bare /> : null;

  const title = user.first_name
    ? t('guest.title', { name: user.first_name })
    : t('guest.titleNoName');
  useDocumentTitle(title);

  return (
    <PageStack spacing="wide">
      {/* No welcome title on screen: the stories lead. The heading stays for screen readers and the tab. */}
      <h1 className="sr-only">{title}</h1>
      <HomeSlider
        slides={[
          ...(quiz
            ? [
                {
                  key: 'finder',
                  label: t('guest.story.finder'),
                  icon: 'compass' as const,
                  tone: 'finder' as const,
                  picture: finderPicture,
                  node: quiz,
                  more: <PathwaysDetails />,
                },
              ]
            : []),
          {
            key: 'consult',
            label: t('guest.story.consult'),
            icon: 'clock',
            tone: 'consult',
            picture: consultPicture,
            node: (
              <ConsultBanner
                next={next}
                held={held}
                onBook={ON_SERVER.bookingCalendar ? () => setBooking({}) : undefined}
              />
            ),
            // The week's free times, until a session is booked.
            ...(!next &&
              ON_SERVER.bookingCalendar && {
                more: <ConsultDetails onBook={setBooking} />,
              }),
          },
          {
            key: 'selfApply',
            label: t('guest.story.selfApply'),
            icon: 'cap',
            tone: 'selfapply',
            picture: selfApplyPicture,
            node: <SelfApplyBanner />,
            more: <SelfApplyDetails />,
          },
          {
            key: 'turkey',
            label: t('guest.story.turkey'),
            icon: 'sparkle',
            tone: 'turkey',
            picture: turkeyPicture,
            flag: 'TR',
            node: <TurkeyBanner />,
            more: <TurkeyDetails />,
          },
        ]}
      />
      {booking && <BookingDialog open onClose={() => setBooking(null)} initial={booking} />}
    </PageStack>
  );
}
