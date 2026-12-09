import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { DatePicker } from '@/components/ui/DatePicker';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { INSTALMENT_WHEN, MAX_INSTALMENTS, type Instalment, type InstalmentWhen } from '../api';
import { useSalesFormat } from '../format';
import { scheduleProblem, scheduleTotal } from '../plan';

/** Every way a later instalment can be due (the prepayment is always the first row). */
const LATER: Exclude<InstalmentWhen, 'signing'>[] = INSTALMENT_WHEN.filter(
  (when): when is Exclude<InstalmentWhen, 'signing'> => when !== 'signing',
);

/**
 * The instalments as the seller and the customer agree them in the session (S47): any amounts and
 * count, each on a date or at a step of the case. The first is the prepayment, due at signing. An
 * amount typed stays as typed («دستی»); the page spreads what is left over the others (`rebalance`)
 * until the seller lets a row go back to automatic.
 */
export function ScheduleEditor({
  schedule,
  total,
  currency = 'IRT',
  onChange,
}: {
  schedule: Instalment[];
  /** The contract's price after the discount, in `currency`. */
  total: number;
  /** ISO code of the contract's money (S74). */
  currency?: string;
  onChange: (schedule: Instalment[]) => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const money = (value: number) => s.exact(value, currency);
  const unit = f.amountParts(1, currency, t('payments.invoice.toman')).unit;
  const sum = scheduleTotal(schedule);
  const gap = total - sum;
  const problem = scheduleProblem(schedule, total);

  const change = (index: number, row: Partial<Instalment>) =>
    onChange(schedule.map((item, at) => (at === index ? { ...item, ...row } : item)));

  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-1 text-sm font-semibold text-text-2">
        {t('offer.schedule.title')}
      </legend>
      <p className="m-0 text-[13px] leading-6 text-text-2">{t('offer.schedule.hint')}</p>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {schedule.map((row, index) => {
          const number = f.number(index + 1);
          return (
            <li
              key={index}
              className="flex flex-col gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  {index === 0
                    ? t('offer.schedule.prepayment')
                    : t('offer.schedule.row', { n: number })}
                  {row.fixed ? (
                    <button
                      type="button"
                      onClick={() => change(index, { fixed: false })}
                      aria-label={t('offer.schedule.release', { n: number })}
                      title={t('offer.schedule.release', { n: number })}
                      className="inline-flex h-6 items-center gap-1 rounded-full bg-tint px-2.5 text-xs font-medium text-primary-text hover:brightness-95"
                    >
                      {t('offer.schedule.fixed')}
                      <Icon name="close" size={12} />
                    </button>
                  ) : (
                    <span className="inline-flex h-6 items-center rounded-full bg-neutral-tint px-2.5 text-xs font-medium text-neutral">
                      {t('offer.schedule.auto')}
                    </span>
                  )}
                </span>
                {index > 0 && (
                  <IconButton
                    icon="trash"
                    tone="danger"
                    aria-label={t('offer.schedule.remove', { n: number })}
                    onClick={() => onChange(schedule.filter((_, at) => at !== index))}
                  />
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {index === 0 ? (
                  <TextField
                    label={t('offer.schedule.when')}
                    value={t('offer.schedule.whenOption.signing')}
                    readOnly
                  />
                ) : (
                  <SelectField
                    label={t('offer.schedule.when')}
                    value={row.when}
                    onChange={(when) =>
                      change(index, { when, date: when === 'date' ? row.date : null })
                    }
                    options={LATER.map((when) => ({
                      value: when,
                      label: t(`offer.schedule.whenOption.${when}`),
                    }))}
                  />
                )}
                <AmountField
                  label={t('offer.schedule.amount', { unit })}
                  hint={row.amount ? money(row.amount) : undefined}
                  value={row.amount || null}
                  // Typing (or emptying) fixes the row; «دستی» gives it back to the automatic share.
                  onChange={(amount) => change(index, { amount: amount ?? 0, fixed: true })}
                />
                {row.when === 'date' && (
                  <DatePicker
                    only="future"
                    label={t('offer.schedule.date')}
                    value={row.date ?? ''}
                    onChange={(date) => change(index, { date: date || null })}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={schedule.length >= MAX_INSTALMENTS}
          // An automatic row: it takes its share of what the typed rows leave.
          onClick={() => onChange([...schedule, { amount: 0, when: 'date', date: null }])}
        >
          {t('offer.schedule.add')}
        </Button>
        {schedule.some((row) => row.fixed) && (
          <Button
            variant="quiet"
            onClick={() => onChange(schedule.map((row) => ({ ...row, fixed: false })))}
          >
            {t('offer.schedule.releaseAll')}
          </Button>
        )}
      </div>

      <p
        aria-live="polite"
        className={`m-0 rounded-2xl px-4 py-3 text-sm ${gap === 0 ? 'bg-good-tint text-good' : 'bg-warn-tint text-warn'}`}
      >
        {t('offer.schedule.total', { sum: money(sum), total: money(total) })}
        {gap !== 0 &&
          ` · ${gap > 0 ? t('offer.schedule.left', { amount: money(gap) }) : t('offer.schedule.over', { amount: money(-gap) })}`}
      </p>
      {problem && (
        <p id="offer-schedule-problem" role="alert" className="m-0 text-sm leading-6 text-danger">
          {problem.kind === 'over'
            ? t('offer.schedule.typedOver', { amount: money(problem.gap) })
            : t('offer.schedule.allTyped', {
                amount: money(Math.abs(problem.gap)),
                direction: t(problem.gap > 0 ? 'offer.schedule.short' : 'offer.schedule.extra'),
              })}
        </p>
      )}
    </fieldset>
  );
}
