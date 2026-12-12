import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { TurkeyDocumentRow } from '@/components/applicant/TurkeyDocumentRow';
import { FileDrop } from '@/components/ui/Files';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { REVIEW_TYPES, type ReviewDocument, type ReviewKind } from '@/lib/applicant/journey';
import type { TurkeyCase } from '@/lib/applicant/turkey';
import { toast } from '@/lib/toast';
import {
  OFFERED_KINDS,
  useStartWriting,
  type OfferedKind,
  type WritingOffer,
} from '@/lib/applicant/writingOffers';
import { ReviewFile } from './ReviewFile';
import { UPLOAD_KINDS } from './tray';
import { useReviewUpload } from './useReviewUpload';

/** A row of a white grouped list, as on iOS: a hairline under it that starts after its icon. */
const ROW =
  "relative px-3.5 lg:px-[18px] not-last:after:absolute not-last:after:inset-x-0 not-last:after:bottom-0 not-last:after:start-[62px] not-last:after:h-px not-last:after:bg-(--hair) not-last:after:content-[''] lg:not-last:after:start-[66px]";
const LIST = 'm-0 list-none overflow-hidden rounded-[22px] bg-surface p-0 shadow-panel';

/** Each document's picture in its row. */
const KIND_ICON: Partial<Record<ReviewKind, IconName>> = {
  transcript: 'document',
  language: 'chat',
  degree: 'graduation',
  passport: 'user',
};

/** A section's heading line: the title, and a quiet note at the end. */
function Head({ id, title, end }: { id: string; title: string; end?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-1">
      <h2 id={id} className="m-0 text-[17px] font-extrabold lg:text-[19px]">
        {title}
      </h2>
      {end}
    </div>
  );
}

/**
 * The documents tab's two lists without a contract (mockup «پنل مشتری بدون قرارداد»). "Your
 * documents": the ones only the person can send (Turkey's list for their degree once they have one,
 * or else the free review's), the next one with the main upload. Then "we write your texts": cards
 * in a sideways row on phones, a list beside the documents on laptops, each with its price. `after`
 * goes under the documents (the call line).
 */
export function DocumentList({
  files,
  offers,
  turkey,
  privacy,
  after,
}: {
  files: ReviewDocument[];
  offers: WritingOffer[];
  /** The Turkey request, once it has its document list. */
  turkey: TurkeyCase | null;
  /** Who sees the files, at the end of the heading. */
  privacy: string;
  after?: ReactNode;
}) {
  const { t } = useTranslation('documents');
  const { t: tc } = useTranslation();
  const f = useFormat();
  const others = [...new Set(files.map((file) => file.kind))].filter(
    (kind) => !([...UPLOAD_KINDS, ...OFFERED_KINDS] as readonly ReviewKind[]).includes(kind),
  );
  const kinds: ReviewKind[] = [...UPLOAD_KINDS, ...others];
  // The first document not in yet: its row's upload is the main button.
  const nextUpload = UPLOAD_KINDS.find((kind) => !files.some((file) => file.kind === kind));
  const required = turkey?.documents.filter((doc) => doc.required) ?? [];
  const left = required.filter((doc) => doc.status === 'missing').length;
  const [done, total] = turkey
    ? [required.length - left, required.length]
    : [
        UPLOAD_KINDS.filter((kind) => files.some((file) => file.kind === kind)).length,
        UPLOAD_KINDS.length,
      ];

  return (
    <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-4">
        <section aria-labelledby="docs-have" className="flex flex-col gap-2 lg:gap-2.5">
          <Head
            id="docs-have"
            title={t('newUser.have.title')}
            end={
              <span className="flex items-center gap-1 text-xs text-text-2 lg:text-[13px]">
                <Icon name="lock" size={13} />
                {privacy}
                <span className="sr-only">
                  {' · '}
                  {turkey?.answers
                    ? t('newUser.turkey.level', { degree: tc(`degree.${turkey.answers.degree}`) })
                    : t('newUser.have.count', { n: f.number(done), total: f.number(total) })}
                </span>
              </span>
            }
          />
          <ul className={LIST}>
            {turkey
              ? turkey.documents.map((doc) => <TurkeyDocumentRow key={doc.id} doc={doc} tagged />)
              : kinds.map((kind) => (
                  <HaveRow
                    key={kind}
                    kind={kind}
                    files={files.filter((file) => file.kind === kind)}
                    next={kind === nextUpload}
                  />
                ))}
            {turkey && (
              <li className={`bg-row-highlight py-4 text-sm leading-7 text-text-2 ${ROW}`}>
                {left > 0
                  ? t('newUser.turkey.left', { n: f.number(left) })
                  : t('newUser.turkey.allIn')}
              </li>
            )}
          </ul>
        </section>
        {after}
      </div>

      <section aria-labelledby="docs-texts" className="flex min-w-0 flex-col gap-2 lg:gap-2.5">
        <Head
          id="docs-texts"
          title={t('newUser.texts.title')}
          end={
            offers.length > 0 && (
              <span className="text-[13px] text-text-2 max-lg:hidden">
                {t('newUser.texts.payLater')}
              </span>
            )
          }
        />
        <ul className="m-0 -mx-4 flex [scrollbar-width:none] list-none gap-2.5 overflow-x-auto px-4 pt-0.5 pb-3 lg:mx-0 lg:block lg:overflow-hidden lg:rounded-[22px] lg:bg-surface lg:p-1 lg:shadow-panel">
          {OFFERED_KINDS.map((kind) => (
            <TextCard
              key={kind}
              kind={kind}
              files={files.filter((file) => file.kind === kind)}
              offer={offers.find((offer) => offer.kind === kind)}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

type OfferState = 'none' | 'draft' | 'paid' | 'writing' | 'ready';

function stateOf(offer: WritingOffer): OfferState {
  const { order } = offer;
  if (!order) return 'none';
  if (!order.paid) return 'draft';
  return order.step === 'form' ? 'paid' : order.step;
}

/** A document the person sends: its row, the upload at the end, its files once sent. */
function HaveRow({
  kind,
  files,
  next = false,
}: {
  kind: ReviewKind;
  files: ReviewDocument[];
  /** The next document to send: a filled icon and the main upload, labelled on phones too. */
  next?: boolean;
}) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const { send, pending } = useReviewUpload();
  const [open, setOpen] = useState(false);
  const name = t(`review.kinds.${kind}`);
  const sent = files.length > 0;
  const panel = `docs-have-${kind}-files`;
  const hint = (UPLOAD_KINDS as readonly string[]).includes(kind)
    ? t(`newUser.have.hint.${kind as (typeof UPLOAD_KINDS)[number]}`)
    : '';

  return (
    <li className={ROW}>
      <div className="flex min-h-[62px] items-center gap-3 py-2 lg:min-h-[68px]">
        <span
          aria-hidden="true"
          className={`flex size-9 flex-none items-center justify-center rounded-[10px] ${
            next ? 'bg-primary text-on-primary' : 'bg-tint text-primary-text'
          }`}
        >
          <Icon name={KIND_ICON[kind] ?? 'document'} size={19} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">{name}</span>
          <span className="truncate text-xs text-text-2">
            {sent ? t('newUser.have.sentMeta', { n: f.number(files.length) }) : hint}
          </span>
        </span>
        {sent ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            aria-label={t(open ? 'newUser.have.hide' : 'newUser.have.files')}
            onClick={() => setOpen(!open)}
            className="flex size-11 flex-none items-center justify-center"
          >
            <span className="flex size-6 items-center justify-center rounded-full bg-good text-white">
              <Icon name={open ? 'chevronDown' : 'check'} size={14} />
            </span>
          </button>
        ) : (
          <FileDrop
            id={`docs-have-${kind}`}
            compact
            keepLabel={next}
            iconOnly={!next}
            small
            variant={next ? 'primary' : 'soft'}
            icon="upload"
            accept={REVIEW_TYPES}
            disabled={pending}
            chooseLabel={t('newUser.have.upload')}
            inputLabel={t('review.chooseFor', { kind: name })}
            onFile={(file) => send(kind, file)}
          />
        )}
      </div>
      {sent && open && (
        <div id={panel} className="flex flex-col gap-3 pb-4">
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 xl:grid-cols-2">
            {files.map((file) => (
              <ReviewFile key={file.id} file={file} />
            ))}
          </ul>
          <FileDrop
            id={`docs-have-${kind}-more`}
            compact
            keepLabel
            variant="soft"
            icon="upload"
            accept={REVIEW_TYPES}
            disabled={pending}
            chooseLabel={t('newUser.have.more')}
            inputLabel={t('review.chooseFor', { kind: name })}
            onFile={(file) => send(kind, file)}
          />
        </div>
      )}
    </li>
  );
}

/**
 * A text of the case: on phones a card in the sideways row, on laptops a row of the list. Its price
 * (and the one before a discount), and the whole card orders the writing (the form opens now,
 * payment at its final submit); once ordered, it goes back to the form or the order. A small upload
 * in its corner is for a text the person already has.
 */
function TextCard({
  kind,
  files,
  offer,
}: {
  kind: OfferedKind;
  files: ReviewDocument[];
  offer?: WritingOffer | undefined;
}) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const navigate = useNavigate();
  const start = useStartWriting();
  const { send, pending } = useReviewUpload();
  const name = t(`review.kinds.${kind}`);
  const state = offer ? stateOf(offer) : null;
  const sent = files.length > 0;
  const stretch = 'absolute inset-0 rounded-[inherit] focus-visible:outline-offset-[-2px]';

  const meta = sent ? (
    <span className="text-xs text-good">
      {t('newUser.have.sentMeta', { n: f.number(files.length) })}
    </span>
  ) : state && state !== 'none' ? (
    <span className="text-xs font-bold text-primary-text">{t(`newUser.write.state.${state}`)}</span>
  ) : offer ? (
    <span className="flex flex-wrap items-baseline gap-x-1.5 lg:flex-col lg:items-end lg:gap-0">
      <span className="text-[13px] font-bold text-primary-text">
        {t('newUser.texts.price', { price: f.number(offer.price) })}
      </span>
      {offer.old_price !== null && (
        <del className="text-[11px] text-text-3">{f.number(offer.old_price)}</del>
      )}
    </span>
  ) : null;

  return (
    <li className="relative flex w-[150px] flex-none flex-col gap-2.5 rounded-[20px] bg-surface p-3.5 shadow-panel lg:w-auto lg:flex-row lg:items-center lg:gap-3.5 lg:rounded-[18px] lg:px-4 lg:py-3.5 lg:shadow-none lg:hover:bg-canvas">
      <span
        aria-hidden="true"
        className="flex size-[38px] flex-none items-center justify-center rounded-xl bg-[linear-gradient(140deg,#c94a96,#6e1050)] text-white lg:size-10"
      >
        <Icon name={sent ? 'check' : 'pen'} size={18} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 lg:flex-1">
        <span className="text-sm font-extrabold lg:text-[15px]">{name}</span>
        <span className="text-xs leading-6 text-text-2 max-lg:hidden">
          {t(`newUser.write.pitch.${kind}`)}
        </span>
      </span>
      {meta}
      {offer && !sent && state !== 'none' && (
        <Link
          to={`/documents/${kind}`}
          className={stretch}
          aria-label={`${name}: ${t(state === 'draft' ? 'newUser.write.continue' : 'newUser.write.view')}`}
        />
      )}
      {offer && !sent && state === 'none' && (
        <button
          type="button"
          className={stretch}
          disabled={start.isPending}
          aria-label={t('newUser.texts.writeFor', { name })}
          onClick={() =>
            start.mutate(kind, {
              onSuccess: () => void navigate(`/documents/${kind}`),
              onError: () => toast.error(t('newUser.write.startError')),
            })
          }
        />
      )}
      {!sent && (
        <span className="absolute end-2 top-2 z-10 lg:static lg:order-last">
          <FileDrop
            id={`docs-have-${kind}`}
            compact
            iconOnly
            small
            variant="soft"
            icon="upload"
            accept={REVIEW_TYPES}
            disabled={pending}
            chooseLabel={t('newUser.texts.mine')}
            inputLabel={t('review.chooseFor', { kind: name })}
            onFile={(file) => send(kind, file)}
          />
        </span>
      )}
    </li>
  );
}
