import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Icon } from '@/components/ui/Icon';
import type { OfferInstalment } from '@/lib/agreement/api';
import { useFormat } from '@/lib/i18n/useFormat';

/**
 * «اقساط» on the offer: the first instalment (the prepayment) and the rest, each with its amount and
 * when it is due (a day, an event, or at signing), and the rule that the contract starts only once
 * the first one is paid.
 */
export function InstalmentsSection({
  instalments,
  currency,
  number,
}: {
  instalments: OfferInstalment[];
  currency: string | null;
  number: string;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const toman = (amount: string) => t('offer.plan.toman', { amount });
  const when = (row: OfferInstalment) =>
    row.due_date ? f.date(row.due_date) : (row.condition ?? t('offer.plan.atSigning'));

  return (
    <section aria-labelledby="offer-plan" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-plan" number={number}>
        {t('offer.plan.title')}
      </GuestHeading>
      <p className="m-0 flex items-start gap-2.5 rounded-2xl bg-tint p-3.5 text-small leading-7 font-semibold text-primary-text">
        <Icon name="info" size={18} className="mt-1 flex-none" />
        {t('offer.plan.activates')}
      </p>
      <ol className="m-0 list-none rounded-[20px] bg-surface px-4 shadow-[0_0_0_0.8px_var(--academy-rim)] lg:rounded-[24px] lg:px-7">
        {instalments.map((row, index) => (
          <li
            key={row.id}
            className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hair py-3 last:border-b-0"
          >
            <span className="flex flex-col gap-0.5">
              <span className="text-small font-bold">
                {index === 0
                  ? t('offer.plan.first')
                  : t('offer.plan.nth', { n: f.number(index + 1) })}
              </span>
              <span className="text-caption text-text-2">{when(row)}</span>
            </span>
            <span className="text-small font-semibold tabular-nums">
              {f.price(row.amount, currency, toman)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
