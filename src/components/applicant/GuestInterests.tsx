import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { InterestsCard } from '@/components/applicant/InterestsCard';
import hero from '@/components/applicant/heroCard.module.css';
import { Icon } from '@/components/ui/Icon';
import { guestInterestsQuery, useSaveGuestInterests } from '@/lib/applicant/interests';
import { useFormat } from '@/lib/i18n/useFormat';

/**
 * Research interests before a contract, kept on the account (the case starts with them), and what
 * they already find: how many professors in Scorize's list work on them, a few without names. The
 * bot writes to them once the case starts. On the applications and contract tabs without a contract.
 * The professors sit on the indigo card of the mockup «پنل مشتری بدون قرارداد».
 */
export function GuestInterests({ id }: { id: string }) {
  const { t } = useTranslation('applications');
  const f = useFormat();
  const { data } = useSuspenseQuery(guestInterestsQuery);
  const save = useSaveGuestInterests();

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
      <InterestsCard
        id={id}
        interests={data.interests}
        save={save}
        title={t('interests.title')}
        subtitle={t('interests.subtitle')}
      />
      <section
        aria-labelledby={`${id}-professors`}
        className={`${hero.card} ${hero.indigo} flex flex-col gap-3.5 p-[22px] lg:p-7`}
      >
        <h2 id={`${id}-professors`} className={`${hero.chip} m-0 self-start`}>
          <Icon name="lock" size={13} />
          {t('interests.professors')}
        </h2>
        {data.interests.length > 0 ? (
          <>
            <p className="m-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-[40px] leading-tight font-light tracking-tight lg:text-[48px]">
                {f.number(data.professors)}
              </span>
              <span className="text-[15px] text-white/72">
                {t('interests.universities', { n: f.number(data.universities) })}
              </span>
            </p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {data.sample.map((row, index) => (
                <li
                  key={`${row.interest}-${String(index)}`}
                  className={`${hero.glass} flex items-center justify-between gap-3 rounded-[14px] px-4 py-2.5`}
                >
                  <span className="text-[13px] text-white/72">
                    {row.country} · <bdi>{row.interest}</bdi>
                  </span>
                  <Icon name="lock" size={14} className="flex-none text-white/70" />
                </li>
              ))}
            </ul>
            <p className="m-0 text-[13px] leading-6 text-white/72">{t('interests.bot')}</p>
          </>
        ) : (
          <p className="m-0 text-[15px] leading-7 text-white/72">{t('interests.empty')}</p>
        )}
      </section>
    </div>
  );
}
