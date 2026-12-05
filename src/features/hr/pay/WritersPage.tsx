import { useSuspenseQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { Icon } from '@/components/ui/Icon';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { ApiError } from '@/lib/api/client';
import { parseValue, toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { writerRatesQuery, type WriterRate } from './api';
import { useDeleteWriterRate, useNewWriterRate } from './mutations';

/** The API's refusals (`rate_exists`, `used`) in the page's words; anything else is the general error. */
function errorKey(error: unknown) {
  const code = error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : null;
  if (code === 'rate_exists') return 'pay.writers.errors.rate_exists' as const;
  if (code === 'used') return 'pay.writers.errors.used' as const;
  return 'error' as const;
}

/**
 * «نویسنده‌ها» under «حقوق و پاداش» (moved from finance's «دستمزد نویسنده‌ها», same mockup
 * «صفحه‌های تازه»): what a writer earns for each delivered order of a kind, the kind's default and
 * each writer's own, from a day on. Finance's «پرداختنی‌ها» prices a month's delivered orders with
 * the rate in force on each one's delivery day, and pays them. Django: `api/hr/v1/writer-rates/`.
 */
export default function WritersPage() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data } = useSuspenseQuery(writerRatesQuery);
  const remove = useDeleteWriterRate();
  const kindName = (kind: string) => t(`writingKind.${kind}`, { defaultValue: kind });
  // The rate in force now for each kind (newest first per writer), and each writer's own.
  const today = new Date().toISOString().slice(0, 10);
  const current = (rates: WriterRate[]) =>
    rates.find((rate) => rate.starts <= today) ?? rates.at(-1) ?? null;
  const missing = data.kinds.filter(
    (kind) => !data.rates.some((rate) => rate.kind === kind.value && rate.writer === null),
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-2xl text-sm text-text-2">{t('pay.writers.subtitle')}</p>
      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-labelledby="writer-rates"
          className="min-w-0 flex-[999_1_640px] overflow-hidden rounded-[26px] border border-hair bg-surface"
        >
          <div className="flex items-baseline justify-between px-6 pt-5 pb-4">
            <h2 id="writer-rates" className="m-0 font-display text-[18px] font-extrabold">
              {t('pay.writers.rates')}
            </h2>
            <span className="text-[13px] text-text-2">{t('pay.writers.perOrder')}</span>
          </div>
          {data.kinds.map((kind) => {
            const rates = data.rates.filter((rate) => rate.kind === kind.value);
            const base = current(rates.filter((rate) => rate.writer === null));
            const writers = [
              ...new Set(rates.filter((rate) => rate.writer).map((rate) => rate.writer?.id)),
            ];
            return (
              <div key={kind.value} className="border-t border-hair">
                <div className="flex items-center gap-3.5 bg-canvas px-6 py-3.5">
                  <span
                    aria-hidden="true"
                    className="flex size-10 flex-none items-center justify-center rounded-xl bg-warn-tint text-warn"
                  >
                    <Icon name="pen" size={18} />
                  </span>
                  <span className="flex-1 font-extrabold">{kindName(kind.value)}</span>
                  <span className="text-[12px] text-text-2">{t('pay.writers.default')}</span>
                  <strong className="min-w-32 text-end tabular-nums">
                    {base ? f.number(base.amount) : t('pay.writers.noDefault')}
                  </strong>
                  <span className="w-9" />
                </div>
                {writers.map((id) => {
                  const rate = current(rates.filter((item) => item.writer?.id === id));
                  if (!rate?.writer) return null;
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-3.5 border-t border-hair px-6 py-3"
                    >
                      <span className="w-10" />
                      <span
                        aria-hidden="true"
                        className="flex size-8 items-center justify-center rounded-full bg-tint text-[13px] font-bold text-primary-text"
                      >
                        {rate.writer.name.slice(0, 1)}
                      </span>
                      <span className="flex-1">{rate.writer.name}</span>
                      <span className="text-[12px] text-text-2">
                        {t('pay.writers.since', { date: f.dateShort(`${rate.starts}T12:00:00`) })}
                      </span>
                      <strong className="min-w-32 text-end tabular-nums">
                        {f.number(rate.amount)}
                      </strong>
                      <ConfirmIconButton
                        icon="close"
                        aria-label={t('pay.writers.remove', {
                          kind: kindName(rate.kind),
                          name: rate.writer.name,
                        })}
                        disabled={remove.isPending}
                        onConfirm={() =>
                          remove.mutate(rate.id, {
                            onSuccess: () => toast.success(t('pay.writers.removed')),
                            onError: (error) => toast.error(t(errorKey(error))),
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
          {missing.length > 0 && (
            <p className="m-0 flex items-center gap-2.5 border-t border-hair bg-warn-tint px-6 py-3.5 text-[13px] text-warn">
              <Icon name="alert" size={18} className="flex-none" />
              {t('pay.writers.missing', {
                kinds: f.list(missing.map((kind) => kindName(kind.value))),
              })}
            </p>
          )}
        </section>
        <div className="flex-[1_1_360px]">
          <NewRate kinds={data.kinds.map((kind) => kind.value)} writers={data.writers} />
        </div>
      </div>
    </div>
  );
}

function NewRate({ kinds, writers }: { kinds: string[]; writers: { id: number; name: string }[] }) {
  const { t } = useTranslation('hr');
  const save = useNewWriterRate();
  const [forOne, setForOne] = useState<'all' | 'one'>('all');
  const [writer, setWriter] = useState('');
  const [kind, setKind] = useState<string | null>(kinds[0] ?? null);
  const [amount, setAmount] = useState<number | null>(null);
  const [starts, setStarts] = useState(toValue(new Date(), false));
  const ready = kind && amount && (forOne === 'all' || writer);
  const send = () => {
    const day = parseValue(starts);
    if (!ready || !day || !kind || !amount) return;
    save.mutate(
      {
        writer: forOne === 'one' ? Number(writer) : null,
        kind,
        amount,
        starts: day.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' }),
      },
      {
        onSuccess: () => {
          toast.success(t('pay.writers.saved'));
          setAmount(null);
        },
        onError: (error) => toast.error(t(errorKey(error))),
      },
    );
  };
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-4 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
    >
      <h2 id={titleId} className="m-0 font-display text-[17px] font-extrabold">
        {t('pay.writers.new')}
      </h2>
      <ChoiceGroup
        legend={t('pay.writers.for')}
        look="duo"
        value={forOne}
        onChange={setForOne}
        options={[
          { value: 'all', label: t('pay.writers.forAll') },
          { value: 'one', label: t('pay.writers.forOne') },
        ]}
      />
      {forOne === 'one' && (
        <SelectField
          label={t('pay.writers.writer')}
          value={writer}
          onChange={setWriter}
          options={[
            { value: '', label: t('pay.writers.pickWriter') },
            ...writers.map((person) => ({ value: String(person.id), label: person.name })),
          ]}
        />
      )}
      <ChoiceGroup
        legend={t('pay.writers.kind')}
        look="pills"
        value={kind}
        onChange={setKind}
        options={kinds.map((value) => ({
          value,
          label: t(`writingKind.${value}`, { defaultValue: value }),
        }))}
      />
      <AmountField
        label={t('pay.writers.amount')}
        size="lg"
        className="text-end text-[24px] font-extrabold shadow-[inset_0_0_0_2px_var(--primary)]"
        trailing={<span className="px-3 text-sm text-text-2">{t('pay.writers.currency')}</span>}
        value={amount}
        onChange={setAmount}
      />
      <LazyDatePicker label={t('pay.writers.starts')} value={starts} onChange={setStarts} />
      <p className="m-0 text-[12px] leading-6 text-text-2">{t('pay.writers.startsHint')}</p>
      <Button
        size="lg"
        shape="rounded"
        className="w-full font-extrabold"
        disabled={!ready || save.isPending}
        onClick={send}
      >
        {t('pay.writers.save')}
      </Button>
    </section>
  );
}
