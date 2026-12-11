import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { reviewDocumentsQuery } from '@/lib/applicant/journey';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { turkeyQuery } from '@/lib/applicant/turkey';
import { writingOffersQuery } from '@/lib/applicant/writingOffers';
import { CallLine } from './CallLine';
import { GuestDocuments } from './GuestDocuments';
import { DocumentList } from './DocumentList';
import { TurkeyHero } from './TurkeyHero';
import { TurkeyStatus } from './TurkeyStatus';

const WRAP = 'mx-auto flex w-full max-w-[1080px] flex-col gap-6 lg:gap-7';

/**
 * The documents tab without a contract. Design: canvas "قرارداد و پرداخت: بدون قرارداد",
 * documents. Uploading the documents starts Turkey (the Turkey ticket on the contract tab): a
 * forest hero with the route and the next document, then, once one is in, where the request is
 * (TurkeyStatus). One list holds the documents and the texts we offer to write; a line says the
 * same documents serve other countries; a call request. Until Django serves Turkey
 * (ON_SERVER.turkey) the hero is the free review's. Calm: one coloured card, then white lists
 * (mockup «پنل مشتری بدون قرارداد»).
 */
export function NewUserDocuments({ access }: { access: ApplicantAccess }) {
  return ON_SERVER.turkey ? (
    <TurkeyDocuments access={access} />
  ) : (
    <GuestDocuments access={access} />
  );
}

function TurkeyDocuments({ access }: { access: ApplicantAccess }) {
  const { t } = useTranslation('documents');
  const { data: files } = useSuspenseQuery(reviewDocumentsQuery);
  const { data: writing } = useSuspenseQuery(writingOffersQuery);
  const { data: turkey } = useSuspenseQuery(turkeyQuery);
  // Nothing in yet: the hero that says uploading starts Turkey. Then where the request is.
  const started = turkey.documents.some((doc) => doc.status !== 'missing');

  return (
    <div className={WRAP}>
      {started ? <TurkeyStatus data={turkey} /> : <TurkeyHero data={turkey} />}
      <DocumentList
        files={files}
        offers={writing.included ? [] : writing.offers}
        turkey={turkey.documents.length > 0 ? turkey : null}
        privacy={t('newUser.turkey.private')}
        after={
          <>
            <p className="m-0 px-1 text-sm leading-8 text-text-2">
              {t('newUser.turkey.others')}{' '}
              <Link to="/consultations/book" className="font-bold text-primary-text">
                {t('newUser.turkey.book')}
              </Link>
            </p>
            <CallLine phone={access.phone} />
          </>
        }
      />
    </div>
  );
}
