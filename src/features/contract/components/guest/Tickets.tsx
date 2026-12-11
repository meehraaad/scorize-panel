import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import hero from '@/components/applicant/heroCard.module.css';
import { CallRequestButton } from '@/components/applicant/CallRequest';
import { buttonClass } from '@/components/ui/buttonStyles';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { ON_SERVER } from '@/lib/applicant/onServer';
import styles from './Ticket.module.css';

interface TicketProps {
  id: string;
  tone: 'red' | 'plum';
  /** Its flag (Turkey) or flags (the full contract's countries). */
  mark: ReactNode;
  name: string;
  line: string;
  chip: string;
  route: { label: string; stops: string[] };
  /** The same two facts on both tickets, so they compare. */
  facts: [{ label: string; value: string }, { label: string; value: string }];
  main: ReactNode;
  /** A second action, from laptops up. */
  second?: ReactNode;
}

/**
 * One contract as a pass on its coloured card (mockup «پنل مشتری بدون قرارداد»): its flag, name and
 * where it is made, one line; a tear; two facts and the action on the stub. Laptops also show the
 * way to a case in words and a second action.
 */
function Ticket({ id, tone, mark, name, line, chip, route, facts, main, second }: TicketProps) {
  return (
    <article aria-labelledby={id} className={`${hero.card} ${hero[tone]} ${styles.ticket}`}>
      <div className="flex flex-col gap-2 px-[18px] pt-[18px] pb-4 lg:gap-2.5 lg:px-[30px] lg:pt-7 lg:pb-[22px]">
        <div className="flex items-center gap-2.5 lg:gap-3">
          {mark}
          <h3
            id={id}
            className="m-0 flex-1 text-[21px] font-extrabold tracking-[-0.01em] lg:text-[26px]"
          >
            {name}
          </h3>
          <span className={`${hero.chip} flex-none self-center! text-[11px] lg:text-xs`}>
            {chip}
          </span>
        </div>
        <span className="text-[13px] leading-[1.7] text-white/78 lg:text-sm">{line}</span>
        <ol
          aria-label={route.label}
          className="m-0 mt-2.5 flex list-none flex-wrap items-center gap-2 p-0 text-xs font-semibold text-white/85 max-lg:hidden"
        >
          {route.stops.map((stop, index) => (
            <li key={stop} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true" className="h-px w-[18px] bg-white/35" />}
              {stop}
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden="true" className={styles.tear} />
      <div className="flex items-center gap-5 px-[18px] pt-3.5 pb-[18px] lg:gap-[22px] lg:px-[30px] lg:pt-[22px] lg:pb-[26px]">
        <dl className="m-0 flex gap-5 lg:gap-[22px]">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-white/62 lg:text-xs">{fact.label}</dt>
              <dd className="m-0 text-[15px] font-extrabold lg:text-[19px]">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <span className="ms-auto flex gap-2">
          {second && <span className="max-lg:hidden">{second}</span>}
          {main}
        </span>
      </div>
    </article>
  );
}

/** A round flag of three bands. */
function Flag({ bands, across }: { bands: [string, string, string]; across: boolean }) {
  return (
    <span
      className={`flex size-[30px] flex-none overflow-hidden rounded-full shadow-[0_0_0_2px_#6e1050] lg:size-9 ${across ? 'flex-row' : 'flex-col'}`}
    >
      {bands.map((band, index) => (
        <span key={index} className="flex-1" style={{ background: band }} />
      ))}
    </span>
  );
}

const TURKEY_FLAG = (
  <span
    aria-hidden="true"
    className="flex size-[30px] flex-none items-center justify-center rounded-full bg-[#e30a17] shadow-[0_0_0_1.5px_rgb(255_255_255/0.35)] lg:size-9"
  >
    <span className="size-3 -translate-x-px rounded-full shadow-[inset_2px_0_0_0_#fff] lg:size-[15px]" />
  </span>
);

const COUNTRY_FLAGS = (
  <span aria-hidden="true" dir="ltr" className="flex flex-none [&>*+*]:-ml-2.5">
    <Flag bands={['#d52b1e', '#fff', '#d52b1e']} across />
    <Flag bands={['#1b1b1b', '#dd0000', '#ffce00']} across={false} />
    <Flag bands={['#009246', '#fff', '#ce2b37']} across />
  </span>
);

/**
 * The two ways to start, as two passes: Turkey online (upload the documents, sign by SMS, start),
 * the full contract through the office (a session, signing and the prepayment there). Turkey starts
 * from the documents tab once its endpoints are live, a seller's call until then.
 */
export function Tickets({ access }: { access: ApplicantAccess }) {
  const { t } = useTranslation('contract');
  const main = buttonClass(
    'light',
    'h-10! px-4! text-[13px]! font-extrabold lg:h-[46px]! lg:px-5! lg:text-sm!',
  );
  const second = buttonClass(
    'onDark',
    'h-[46px] px-[15px] text-sm shadow-none! bg-white/14 hover:bg-white/20',
  );
  return (
    <div className="grid gap-3 lg:grid-cols-2 lg:gap-7">
      <Ticket
        id="contract-turkey"
        tone="red"
        mark={TURKEY_FLAG}
        name={t('guest.turkey.name')}
        line={t('guest.turkey.line')}
        chip={t('guest.turkey.chip')}
        route={{
          label: t('guest.turkey.route'),
          stops: (['upload', 'sign', 'start'] as const).map((key) => t(`guest.turkey.stop.${key}`)),
        }}
        facts={[
          { label: t('guest.fee'), value: t('guest.turkey.fee') },
          { label: t('guest.prepayment'), value: t('guest.turkey.prepayment') },
        ]}
        main={
          ON_SERVER.turkey ? (
            <Link to="/documents" className={main}>
              {t('guest.turkey.start')}
            </Link>
          ) : (
            <CallRequestButton
              label={t('guest.turkey.call')}
              className={main}
              phone={access.phone}
              topic="turkey"
              page="contract"
              reason="guest"
            />
          )
        }
      />
      <Ticket
        id="contract-full"
        tone="plum"
        mark={COUNTRY_FLAGS}
        name={t('guest.full.name')}
        line={t('guest.full.line')}
        chip={t('guest.full.chip')}
        route={{
          label: t('guest.full.route'),
          stops: (['session', 'sign', 'prepay', 'start'] as const).map((key) =>
            t(`guest.full.stop.${key}`),
          ),
        }}
        facts={[
          { label: t('guest.fee'), value: t('guest.full.fee') },
          { label: t('guest.full.payLabel'), value: t('guest.full.pay') },
        ]}
        main={
          <Link to="/consultations/book" className={main}>
            {t('guest.full.book')}
          </Link>
        }
        second={
          <CallRequestButton
            label={t('guest.full.call')}
            className={second}
            phone={access.phone}
            topic="admission"
            page="contract"
            reason="guest"
          />
        }
      />
    </div>
  );
}
