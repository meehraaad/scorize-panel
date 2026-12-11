import { useRef, useState, type ChangeEvent } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { CallRequestButton } from '@/components/applicant/CallRequest';
import { BAR, BAR_MAIN, BAR_SECOND } from '@/components/applicant/guest/GuestActionBar';
import { GOLD, GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { useHeroBackdrop } from '@/components/applicant/guest/useHeroBackdrop';
import { Icon } from '@/components/ui/Icon';
import type { ApplicantAccess } from '@/lib/applicant/access';
import {
  REVIEW_TYPES,
  reviewDocumentsQuery,
  type ReviewDocument,
  type ReviewKind,
} from '@/lib/applicant/journey';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  OFFERED_KINDS,
  useStartWriting,
  writingOffersQuery,
  type AdmissionSample,
  type OfferedKind,
  type WritingOffer,
} from '@/lib/applicant/writingOffers';
import { PaperSeal } from './PaperSeal';
import { ReviewFile } from './ReviewFile';
import { UPLOAD_KINDS } from './tray';
import { useReviewUpload } from './useReviewUpload';

const ACCEPT = REVIEW_TYPES.join(',');
/**
 * A file input over its whole label: the label is the button. Sized and clipped by hand: Safari
 * gives a file input its own width (button and file name) whatever its insets, which pushed the
 * page wider than the phone.
 */
const PICKER = 'absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed';
const FOCUS =
  'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus';

/** A label that opens the file picker for `kind` and sends the file for the free review. */
function Picker({
  kind,
  label,
  className,
  children,
}: {
  kind: ReviewKind;
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  const { send, pending } = useReviewUpload();
  return (
    <label
      className={`relative overflow-hidden ${FOCUS} has-[input:disabled]:opacity-50 ${className}`}
    >
      {children}
      <input
        type="file"
        accept={ACCEPT}
        aria-label={label}
        disabled={pending}
        className={PICKER}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          send(kind, event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </label>
  );
}

type OfferState = 'none' | 'draft' | 'paid' | 'writing' | 'ready';
function stateOf({ order }: WritingOffer): OfferState {
  if (!order) return 'none';
  if (!order.paid) return 'draft';
  return order.step === 'form' ? 'paid' : order.step;
}

/** Orders a text (the form opens now, payment at its final submit), or goes back to its order. */
function useWrite() {
  const { t } = useTranslation('documents');
  const navigate = useNavigate();
  const start = useStartWriting();
  return {
    pending: start.isPending,
    write: (kind: OfferedKind) =>
      start.mutate(kind, {
        onSuccess: () => void navigate(`/documents/${kind}`),
        onError: () => toast.error(t('newUser.write.startError')),
      }),
  };
}

/**
 * The documents tab without a contract, for someone who knows nothing yet (mockup «مدارک و نگارش»
 * on the canvas «صفحهٔ قرارداد برای کاربر سرد»). Two goals: one document in (one is enough for the
 * free review), and the writing sold (the statement of purpose first). The feeling on the home's
 * gradient, then the four documents, the texts we write with their prices, those who went with
 * them, and the bar: upload the next document, order the writing.
 */
export function GuestDocuments({ access }: { access: ApplicantAccess }) {
  const { t, i18n } = useTranslation('documents');
  const f = useFormat();
  const { ref: hero, over, style: heroStyle } = useHeroBackdrop<HTMLElement>();
  const { data: files } = useSuspenseQuery(reviewDocumentsQuery);
  const { data: writing } = useSuspenseQuery(writingOffersQuery);
  const [open, setOpen] = useState<ReviewKind | null>(null);
  const number = (n: number) => n.toLocaleString(i18n.language, { minimumIntegerDigits: 2 });

  const sentOf = (kind: ReviewKind) => files.filter((file) => file.kind === kind);
  const done = UPLOAD_KINDS.filter((kind) => sentOf(kind).length > 0).length;
  const next = UPLOAD_KINDS.find((kind) => sentOf(kind).length === 0);
  const offers = writing.included ? [] : writing.offers;
  const sop = offers.find((offer) => offer.kind === 'sop');
  const rest = OFFERED_KINDS.filter((kind) => kind !== 'sop')
    .map((kind) => offers.find((offer) => offer.kind === kind))
    .filter((offer): offer is WritingOffer => !!offer);
  const voice = offers.find((offer) => offer.testimonial?.audio)?.testimonial ?? null;
  const samples = writing.samples.slice(0, 3);
  const nextName = next ? t(`review.kinds.${next}`) : '';

  return (
    <div data-guest-hero className="flex flex-col pb-24 lg:pb-28">
      {/* I. The feeling: one file is the first step */}
      <section
        ref={hero}
        aria-labelledby="docs-cold-title"
        data-stories-over={over || undefined}
        data-mobile-chrome={over ? '--guest-hero-top' : undefined}
        style={heroStyle}
        className="relative text-on-hero"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 bg-[radial-gradient(60%_40%_at_50%_78%,rgb(233_150_190/0.35),transparent_70%),radial-gradient(70%_55%_at_6%_90%,rgb(222_178_102/0.22),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_45%,#7d1458_100%)] max-lg:top-(--hero-top) max-lg:left-1/2 max-lg:w-screen max-lg:-translate-x-1/2 lg:inset-x-0 lg:top-0 lg:rounded-[32px] lg:bg-[radial-gradient(40%_60%_at_22%_85%,rgb(233_150_190/0.32),transparent_70%),radial-gradient(50%_60%_at_95%_100%,rgb(222_178_102/0.18),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_50%,#7d1458_100%)]"
        />
        <div className="relative flex flex-col items-center pb-[60px] lg:min-h-[440px] lg:flex-row lg:gap-10 lg:px-14 lg:pb-0">
          <div className="flex flex-col items-center gap-1 pt-5 pb-5 text-center lg:flex-1 lg:items-start lg:gap-3.5 lg:py-16 lg:text-start">
            <span className="flex items-center gap-3 text-xs font-medium text-[#e9c98f] lg:text-[13px]">
              <span aria-hidden="true" className="w-7 border-t border-[#e9c98f] max-lg:hidden" />
              {t('newUser.cold.eyebrow')}
            </span>
            <h2 id="docs-cold-title" className="m-0 flex flex-col font-display">
              <span className="text-[26px] leading-normal font-light lg:text-[46px]">
                {t('newUser.cold.title1')}
              </span>
              <span className="text-[19px] leading-[1.7] font-bold lg:text-[34px]">
                {t('newUser.cold.title2')}
              </span>
            </h2>
            <p className="m-0 max-w-[460px] text-base leading-loose font-light text-white/75 max-lg:hidden">
              {t('newUser.cold.line')}
            </p>
          </div>
          <PaperSeal />
        </div>
      </section>

      {/* II. The first file (main) and what we write (aside); on phones a sheet over the gradient */}
      <div className="relative grid gap-[22px] bg-canvas pt-[22px] max-lg:-mx-4 max-lg:-mt-[26px] max-lg:rounded-t-[26px] max-lg:px-5 lg:grid-cols-2 lg:gap-14 lg:pt-11">
        <section aria-labelledby="docs-have" className="flex min-w-0 flex-col gap-2 lg:gap-[18px]">
          <div className="flex items-baseline gap-2.5">
            <div className="min-w-0 flex-1">
              <GuestHeading id="docs-have" number={number(1)}>
                {t('newUser.cold.docs.title')}
              </GuestHeading>
            </div>
            <span className={`text-[11px] font-semibold lg:text-xs ${GOLD}`}>
              {done === 0
                ? t('newUser.cold.docs.one')
                : t('newUser.cold.docs.count', {
                    n: f.number(done),
                    total: f.number(UPLOAD_KINDS.length),
                  })}
            </span>
          </div>
          {next && (
            <Picker
              kind={next}
              label={t('review.chooseFor', { kind: nextName })}
              className="flex items-center gap-[18px] rounded-3xl border border-dashed border-[#c9a46a] bg-surface px-6 py-[26px] max-lg:hidden"
            >
              <span className="flex size-14 flex-none items-center justify-center rounded-full bg-linear-160 from-[#4f0b39] to-[#951768] text-white">
                <Icon name="upload" size={24} />
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-[17px] font-bold">
                  {done === 0
                    ? t('newUser.cold.docs.drop')
                    : t('newUser.cold.docs.dropNext', { name: nextName })}
                </span>
                <span className="text-[13px] font-light text-text-2">
                  {t('newUser.cold.docs.dropHint')}
                </span>
              </span>
            </Picker>
          )}
          <ul className="m-0 grid list-none grid-cols-2 border-y border-hair p-0 lg:grid-cols-1 lg:border-t-0">
            {UPLOAD_KINDS.map((kind, at) => (
              <DocTile
                key={kind}
                kind={kind}
                at={at}
                files={sentOf(kind)}
                next={kind === next}
                open={open === kind}
                onToggle={() => {
                  setOpen(open === kind ? null : kind);
                }}
              />
            ))}
          </ul>
          {open && sentOf(open).length > 0 && (
            <ul
              id="docs-cold-files"
              className="m-0 grid list-none grid-cols-1 gap-3 p-0 xl:grid-cols-2"
            >
              {sentOf(open).map((file) => (
                <ReviewFile key={file.id} file={file} />
              ))}
            </ul>
          )}
          <span className="flex items-center gap-1.5 text-[10px] font-light text-text-2 lg:gap-2 lg:text-xs">
            <span aria-hidden="true" className={GOLD}>
              <Icon name="lock" size={12} />
            </span>
            {t('newUser.cold.docs.private')}
          </span>
        </section>

        {(sop || rest.length > 0) && (
          <section
            aria-labelledby="docs-texts"
            className="flex min-w-0 flex-col gap-2 lg:gap-[18px]"
          >
            <GuestHeading id="docs-texts" number={number(2)}>
              {t('newUser.cold.texts.title')}
            </GuestHeading>
            {sop && <SopCard offer={sop} files={sentOf('sop')} />}
            {rest.length > 0 && (
              <ul className="m-0 grid list-none grid-cols-2 border-b border-hair p-0 lg:border-t">
                {rest.map((offer, at) => (
                  <TextCell key={offer.kind} offer={offer} at={at} files={sentOf(offer.kind)} />
                ))}
              </ul>
            )}
          </section>
        )}

        {(voice || samples.length > 0) && (
          <section
            aria-labelledby="docs-went"
            className="flex min-w-0 flex-col gap-2 lg:col-span-2 lg:gap-[22px] lg:pt-2"
          >
            <GuestHeading id="docs-went" number={number(sop || rest.length > 0 ? 3 : 2)}>
              {t('newUser.cold.went.title')}
            </GuestHeading>
            <div
              className={`flex flex-col gap-2 lg:grid lg:items-center lg:gap-10 ${
                voice?.audio ? 'lg:grid-cols-[380px_minmax(0,1fr)]' : ''
              }`}
            >
              {voice?.audio && <Voice name={voice.name} src={voice.audio} />}
              {samples.length > 0 && (
                <ul className="m-0 flex list-none flex-col p-0 lg:grid lg:grid-cols-3">
                  {samples.map((sample, at) => (
                    <Admission key={sample.id} sample={sample} at={at} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      {/* III. The action: always on screen */}
      <div className={BAR}>
        {next ? (
          <Picker
            kind={next}
            label={t('review.chooseFor', { kind: nextName })}
            className={`${BAR_MAIN} cursor-pointer`}
          >
            <Icon name="upload" size={17} />
            {done === 0
              ? t('newUser.cold.bar.upload')
              : t('newUser.cold.bar.uploadNext', { name: nextName })}
          </Picker>
        ) : (
          <CallRequestButton
            label={t('newUser.cold.bar.call')}
            className={BAR_MAIN}
            phone={access.phone}
            topic="admission"
            page="documents"
            reason="guest"
          />
        )}
        {offers.length > 0 ? (
          <a href="#docs-texts" className={BAR_SECOND}>
            {t('newUser.cold.bar.write')}
          </a>
        ) : (
          next && (
            <CallRequestButton
              label={t('newUser.cold.bar.call')}
              className={BAR_SECOND}
              phone={access.phone}
              topic="admission"
              page="documents"
              reason="guest"
            />
          )
        )}
      </div>
    </div>
  );
}

/** One of the four documents: a tile on phones (two by two), a row on laptops. */
function DocTile({
  kind,
  at,
  files,
  next,
  open,
  onToggle,
}: {
  kind: (typeof UPLOAD_KINDS)[number];
  at: number;
  files: ReviewDocument[];
  next: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const name = t(`review.kinds.${kind}`);
  const sent = files.length > 0;
  return (
    <li
      className={`flex items-center gap-2 py-[11px] max-lg:odd:border-e max-lg:odd:border-hair max-lg:odd:pe-3 max-lg:even:ps-3 lg:gap-3.5 lg:py-4 ${
        at > 1 ? 'max-lg:border-t max-lg:border-hair' : ''
      } ${at > 0 ? 'lg:border-t lg:border-hair' : ''}`}
    >
      <span className="flex min-w-0 flex-1 flex-col lg:gap-0.5">
        <span className="text-[13px] font-semibold lg:text-base">{name}</span>
        <span className="truncate text-[10px] font-light text-text-2 lg:text-xs">
          {sent
            ? t('newUser.have.sentMeta', { n: f.number(files.length) })
            : t(`newUser.have.hint.${kind}`)}
        </span>
      </span>
      {sent ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="docs-cold-files"
          aria-label={`${name}: ${t(open ? 'newUser.have.hide' : 'newUser.have.files')}`}
          onClick={onToggle}
          className="flex size-11 flex-none cursor-pointer items-center justify-center"
        >
          <span className="flex size-[26px] items-center justify-center rounded-full bg-good text-white lg:size-[30px]">
            <Icon name={open ? 'chevronDown' : 'check'} size={14} />
          </span>
        </button>
      ) : (
        <Picker
          kind={kind}
          label={t('review.chooseFor', { kind: name })}
          className={`flex size-11 flex-none cursor-pointer items-center justify-center lg:h-[34px] lg:w-auto lg:gap-1.5 lg:rounded-full lg:border lg:border-[#c9a46a] lg:px-4 lg:text-[13px] lg:font-semibold lg:text-[#8a6a2e] dark:lg:text-[#e9c98f]`}
        >
          <span
            aria-hidden="true"
            className={`flex size-[26px] items-center justify-center rounded-full text-[15px] lg:hidden ${
              next
                ? 'bg-linear-160 from-[#4f0b39] to-[#951768] text-white'
                : `border border-[#c9a46a] ${GOLD}`
            }`}
          >
            <Icon name="plus" size={14} />
          </span>
          <span aria-hidden="true" className="max-lg:hidden">
            <Icon name="plus" size={13} />
          </span>
          <span aria-hidden="true" className="max-lg:hidden">
            {t('newUser.have.upload')}
          </span>
        </Picker>
      )}
    </li>
  );
}

/** The price of a text, and the one before a discount. */
function Price({ offer, light = false }: { offer: WritingOffer; light?: boolean }) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  return (
    <span className="flex flex-col lg:flex-row lg:items-baseline lg:gap-2.5">
      <span
        className={`font-bold ${light ? 'text-[15px] lg:text-2xl' : 'text-xs text-primary-text lg:text-sm'}`}
      >
        {f.number(offer.price)}{' '}
        <span className={`font-normal ${light ? 'text-[11px] lg:text-sm' : ''}`}>
          {t('newUser.cold.texts.toman')}
        </span>
      </span>
      {offer.old_price !== null && (
        <del className={`text-[10px] lg:text-sm ${light ? 'text-white/50' : 'text-text-3'}`}>
          {f.number(offer.old_price)}
        </del>
      )}
    </span>
  );
}

/** The statement of purpose, the text we sell first: a dark card with its price and order. */
function SopCard({ offer, files }: { offer: WritingOffer; files: ReviewDocument[] }) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const { write, pending } = useWrite();
  const state = stateOf(offer);
  const sent = files.length > 0;
  const name = t('review.kinds.sop');

  return (
    <article
      aria-labelledby="docs-sop"
      className="relative flex flex-col gap-1.5 overflow-hidden rounded-[22px] bg-[radial-gradient(70%_60%_at_0%_100%,rgb(222_178_102/0.22),transparent_70%),linear-gradient(160deg,#2a061d_0%,#5a0d41_55%,#86175f_100%)] px-[18px] py-4 text-white lg:gap-3 lg:rounded-[28px] lg:px-8 lg:py-[30px]"
    >
      <span className="text-xs font-medium text-[#e9c98f] max-lg:hidden">
        {t('newUser.cold.texts.lead')}
      </span>
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="docs-sop" className="m-0 font-display text-[17px] font-bold lg:text-[28px]">
          {name}{' '}
          <span dir="ltr" className="text-xs font-light text-white/60 lg:text-lg">
            SOP
          </span>
        </h3>
        {offer.discount_ends_at && state === 'none' && (
          <span className="rounded-full border border-[#e9c98f]/50 px-2 py-px text-[10px] text-[#f3dcae] lg:hidden">
            {t('newUser.cold.texts.discount', { date: f.dateShort(offer.discount_ends_at) })}
          </span>
        )}
      </div>
      <p className="m-0 text-[11px] leading-[1.8] font-light text-white/75 lg:text-sm lg:leading-loose">
        <span className="lg:hidden">{t('newUser.cold.texts.sopShort')}</span>
        <span className="max-lg:hidden">{t('newUser.cold.texts.sopPitch')}</span>
      </p>
      {sent ? (
        <span className="text-xs font-semibold text-[#e9c98f]">
          {t('newUser.have.sentMeta', { n: f.number(files.length) })}
        </span>
      ) : state !== 'none' ? (
        <Link
          to="/documents/sop"
          className="mt-1 inline-flex h-[38px] items-center justify-center self-start rounded-full bg-[#fffaf4] px-5 text-[13px] font-bold text-[#6e1050] lg:h-12 lg:px-9 lg:text-[15px]"
        >
          {t(`newUser.write.state.${state}`)} ·{' '}
          {t(state === 'draft' ? 'newUser.write.continue' : 'newUser.write.view')}
        </Link>
      ) : (
        <>
          <div className="mt-1 flex items-center gap-2.5 lg:mt-0 lg:gap-4">
            <span className="flex-1 lg:flex-none">
              <Price offer={offer} light />
            </span>
            {offer.discount_ends_at && (
              <span className="rounded-full border border-[#e9c98f]/50 px-2.5 py-0.5 text-[11px] text-[#f3dcae] max-lg:hidden">
                {t('newUser.cold.texts.discount', { date: f.dateShort(offer.discount_ends_at) })}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 lg:mt-1.5 lg:gap-[18px]">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                write('sop');
              }}
              className="inline-flex h-[38px] cursor-pointer items-center justify-center rounded-full bg-[#fffaf4] px-5 text-[13px] font-bold text-[#6e1050] disabled:opacity-60 max-lg:flex-1 lg:h-12 lg:px-9 lg:text-[15px]"
            >
              {t('newUser.cold.texts.write')}
            </button>
            <Picker
              kind="sop"
              label={t('review.chooseFor', { kind: name })}
              className="min-h-11 content-center text-xs text-white/70 lg:text-[13px]"
            >
              {t('newUser.cold.texts.mine')}
            </Picker>
            <span className="ms-auto text-[11px] font-light text-white/50 max-lg:hidden">
              {t('newUser.cold.texts.payLater')}
            </span>
          </div>
        </>
      )}
    </article>
  );
}

/** Another text we write (the CV, the recommendation): a cell with its price; the cell orders it. */
function TextCell({
  offer,
  at,
  files,
}: {
  offer: WritingOffer;
  at: number;
  files: ReviewDocument[];
}) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const { write, pending } = useWrite();
  const state = stateOf(offer);
  const name = t(`review.kinds.${offer.kind}`);
  const sent = files.length > 0;
  const stretch =
    'absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline-offset-[-2px]';

  return (
    <li
      className={`relative flex flex-col gap-px py-2.5 lg:gap-[3px] lg:py-5 ${
        at % 2 ? 'ps-3 lg:ps-5' : 'border-e border-hair pe-3 lg:pe-5'
      }`}
    >
      <span className="text-[13px] font-semibold lg:text-base">{name}</span>
      <span className="text-[10px] font-light text-text-2 lg:text-xs">
        {t(`newUser.write.pitch.${offer.kind}`)}
      </span>
      <span className="mt-0.5 flex items-baseline justify-between gap-2 lg:mt-2">
        {sent ? (
          <span className="text-xs text-good">
            {t('newUser.have.sentMeta', { n: f.number(files.length) })}
          </span>
        ) : state !== 'none' ? (
          <span className="text-xs font-bold text-primary-text">
            {t(`newUser.write.state.${state}`)}
          </span>
        ) : (
          <Price offer={offer} />
        )}
        <span aria-hidden="true" className={`text-xs max-lg:hidden ${GOLD}`}>
          {t('newUser.cold.texts.write')} ›
        </span>
      </span>
      {!sent && state !== 'none' && (
        <Link
          to={`/documents/${offer.kind}`}
          className={stretch}
          aria-label={`${name}: ${t(state === 'draft' ? 'newUser.write.continue' : 'newUser.write.view')}`}
        />
      )}
      {!sent && state === 'none' && (
        <button
          type="button"
          className={stretch}
          disabled={pending}
          aria-label={t('newUser.texts.writeFor', { name })}
          onClick={() => {
            write(offer.kind);
          }}
        />
      )}
    </li>
  );
}

const WAVE = [
  8, 14, 20, 12, 24, 18, 10, 16, 22, 26, 14, 9, 18, 24, 12, 20, 16, 8, 14, 22, 18, 10, 6, 12, 16,
  10, 8, 5,
];

/** A customer's voice about our writing: a play button, a still wave, their name. */
function Voice({ name, src }: { name: string; src: string }) {
  const { t } = useTranslation('documents');
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <div className="flex items-center gap-2.5 rounded-full bg-surface py-2 ps-2 pe-3 shadow-[inset_0_0_0_1px_var(--hair)] lg:gap-3.5 lg:py-3.5 lg:ps-[18px] lg:pe-[18px]">
      <button
        type="button"
        aria-label={playing ? t('newUser.cold.went.pause') : t('newUser.cold.went.play', { name })}
        onClick={() => {
          const element = audio.current;
          if (!element) return;
          if (element.paused) void element.play();
          else element.pause();
        }}
        className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-full bg-linear-160 from-[#4f0b39] to-[#951768] text-white lg:size-[46px]"
      >
        <Icon name={playing ? 'pause' : 'play'} size={14} />
      </button>
      <span
        aria-hidden="true"
        className="flex h-[22px] flex-1 items-center gap-[3px] overflow-hidden lg:h-[30px]"
      >
        {WAVE.map((height, at) => (
          <span
            // The wave is a fixed picture: its bars never move.
            key={at}
            style={{ height: `${height * 0.8}px` }}
            className={`w-[3px] flex-none rounded-full lg:scale-y-125 ${at < 10 ? 'bg-primary' : 'bg-hair'}`}
          />
        ))}
      </span>
      <span className="text-[11px] font-semibold whitespace-nowrap lg:text-[13px]">{name}</span>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
        onEnded={() => {
          setPlaying(false);
        }}
      />
    </div>
  );
}

/** A recent admission: the university and, quieter, the field and the language score. */
function Admission({ sample, at }: { sample: AdmissionSample; at: number }) {
  const f = useFormat();
  const score =
    sample.ielts !== null
      ? `IELTS ${f.number(sample.ielts)}`
      : sample.toefl !== null
        ? `TOEFL ${f.number(sample.toefl)}`
        : null;
  const meta = [sample.field, score].filter(Boolean).join(' · ');
  return (
    <li
      className={`flex items-center gap-2.5 py-[7px] lg:flex-col lg:items-start lg:gap-1.5 lg:px-6 lg:py-1 ${
        at > 0 ? 'max-lg:border-t max-lg:border-hair lg:border-s lg:border-hair' : ''
      }`}
    >
      <span
        aria-hidden="true"
        className="size-[5px] flex-none rounded-full bg-[#c9a46a] lg:size-[7px]"
      />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold lg:w-full lg:text-[15px]">
        <bdi>{sample.university}</bdi>
        {meta && (
          <span className="font-light text-text-2 lg:block lg:truncate lg:text-xs">
            <span className="lg:hidden"> · </span>
            <bdi>{meta}</bdi>
          </span>
        )}
      </span>
    </li>
  );
}
