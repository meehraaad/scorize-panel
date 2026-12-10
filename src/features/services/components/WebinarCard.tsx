import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import hero from '@/components/applicant/heroCard.module.css';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { type Webinar } from '../api';
import { useRegisterWebinar } from '../mutations';

const UNITS = ['days', 'hours', 'minutes'] as const;

function partsUntil(end: string, now: number) {
  const left = Math.max(0, Math.floor((new Date(end).getTime() - now) / 1000));
  return {
    days: Math.floor(left / 86_400),
    hours: Math.floor((left % 86_400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
  };
}

/** A year in the title ("۲۰۲۷"), drawn large and thin on the card. */
const YEAR = /[0-9۰-۹]{4}/u;

/**
 * The next webinar on the academy's night card (mockup «پنل مشتری بدون قرارداد»): rings of light,
 * the title's year large and thin, a live label, the title, when and how many seats, and sign-up in
 * white. Laptops add a countdown to its start.
 */
export function WebinarCard({ webinar }: { webinar: Webinar }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const navigate = useNavigate();
  const register = useRegisterWebinar();
  const [now, setNow] = useState(() => Date.now());
  const counting = new Date(webinar.starts_at).getTime() > now;
  const year = YEAR.exec(webinar.title)?.[0];

  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [counting]);

  const parts = partsUntil(webinar.starts_at, now);
  const title = year ? webinar.title.replace(YEAR, '').trim() : webinar.title;

  const signUp = () =>
    register.mutate(webinar.id, {
      onError: () => toast.error(t('webinar.error')),
      onSuccess: ({ payment_id }) => {
        if (payment_id !== null) void navigate(`/payments/${String(payment_id)}`);
      },
    });

  return (
    <section
      aria-label={webinar.title}
      className={`${hero.card} ${hero.indigo} flex min-h-[318px] items-end gap-10 p-5 lg:min-h-[340px] lg:px-10 lg:py-9`}
    >
      <span
        aria-hidden="true"
        className="absolute -top-[70px] -left-[60px] -z-10 size-[300px] rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12),0_0_0_36px_rgb(255_255_255/0.03),0_0_0_72px_rgb(255_255_255/0.025)] lg:-top-[120px] lg:left-10 lg:size-[420px] lg:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12),0_0_0_50px_rgb(255_255_255/0.03),0_0_0_100px_rgb(255_255_255/0.025)]"
      />
      {year && (
        <span
          aria-hidden="true"
          className="absolute top-[22px] left-[22px] text-[76px] leading-none font-extralight tracking-[-0.04em] text-white/90 lg:top-10 lg:left-[120px] lg:text-[150px]"
        >
          {year}
        </span>
      )}
      <span
        className={`${hero.chip} absolute top-5 right-5 backdrop-blur-[10px] lg:static lg:hidden`}
      >
        <span
          aria-hidden="true"
          className="size-[7px] rounded-full bg-[#ff6b8b] shadow-[0_0_0_3px_rgb(255_107_139/0.25)]"
        />
        {t('webinar.kicker')}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 lg:gap-3">
        <span className={`${hero.chip} max-lg:hidden`}>
          <span
            aria-hidden="true"
            className="size-[7px] rounded-full bg-[#ff6b8b] shadow-[0_0_0_3px_rgb(255_107_139/0.25)]"
          />
          {t('webinar.kicker')}
        </span>
        <h2 className="m-0 max-w-[260px] text-[23px] leading-normal font-extrabold tracking-[-0.01em] lg:max-w-none lg:text-[34px] lg:leading-[1.4]">
          {title}
        </h2>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/75 lg:gap-x-4 lg:text-sm">
          <span className="flex items-center gap-1.5">
            <Icon name="calendar" size={15} />
            {t('webinar.when', {
              date: f.weekday(webinar.starts_at),
              time: f.time(webinar.starts_at),
            })}
          </span>
          {webinar.seats_left !== null && (
            <span className="flex items-center gap-1.5">
              <Icon name="users" size={15} />
              {t('webinar.seats', { n: f.number(webinar.seats_left) })}
            </span>
          )}
        </span>
        <div className="mt-1 flex items-center gap-2.5 lg:mt-1.5">
          {webinar.registered ? (
            <>
              <p className="m-0 flex-1 text-sm leading-7 text-white/85 lg:flex-none">
                {t('webinar.registered')}
              </p>
              <Link
                to={`/services/events/${String(webinar.id)}`}
                aria-label={t('webinar.details')}
                className={`${hero.glass} flex size-[46px] flex-none items-center justify-center rounded-full text-white lg:hidden`}
              >
                <Icon name="chevronEnd" size={18} />
              </Link>
              <Link
                to={`/services/events/${String(webinar.id)}`}
                className={`${hero.glass} inline-flex h-[50px] items-center rounded-full px-[22px] text-[15px] font-bold text-white max-lg:hidden`}
              >
                {t('webinar.detailsShort')}
              </Link>
            </>
          ) : (
            <button
              type="button"
              onClick={signUp}
              disabled={register.isPending}
              className="h-[46px] flex-1 rounded-full bg-white px-[30px] text-[15px] font-extrabold text-[#2a1f5c] disabled:opacity-60 lg:h-[50px] lg:flex-none"
            >
              {register.isPending
                ? t('webinar.registering')
                : webinar.price > 0
                  ? t('webinar.registerPrice', { amount: f.number(webinar.price) })
                  : t('webinar.register')}
            </button>
          )}
        </div>
      </div>

      {counting && (
        <div className="flex flex-none flex-col items-center gap-2.5 max-lg:hidden">
          <span className="text-xs text-white/70">{t('webinar.until')}</span>
          <div role="timer" aria-label={t('webinar.until')} className="flex gap-2">
            {UNITS.map((unit) => (
              <span
                key={unit}
                className={`${hero.glass} flex size-16 flex-col items-center justify-center rounded-[18px] backdrop-blur-[10px]`}
              >
                <span className="text-2xl leading-[1.1] font-light tabular-nums">
                  {f.number(parts[unit])}
                </span>
                <span className="text-[11px] text-white/65">{t(`webinar.unit.${unit}`)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
