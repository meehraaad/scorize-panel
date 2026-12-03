import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { AmountField } from '@/components/ui/AmountField';
import { Icon } from '@/components/ui/Icon';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { toast } from '@/lib/toast';
import type { CashData, Currency, HandoverOption } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useGiveCash } from '../mutations';

/** «صندوق دفتر · سارا رضایی»: a box by its title and holder. */
function useSideLabel() {
  const { t } = useTranslation('finance');
  return (side: HandoverOption) =>
    side.holder ? t('cash.side', { title: side.title, name: side.holder.name }) : side.title;
}

/**
 * «ثبت تحویل» (canvas board 7): the currency, the giving box (mine, or any for finance), the
 * receiver (a box of the same currency, or that currency's bank account) and the amount, never above
 * what the box can still hand over. The rate is optional and only for the record. Nothing moves
 * until the receiver accepts. Django: `handovers/` POST.
 */
export default function HandoverDialog({ data, onClose }: { data: CashData; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const label = useSideLabel();
  const give = useGiveCash();
  // Only currencies with a cash box: one side of a handover is always one.
  const currencies = [...new Set(data.give_from.map((side) => side.currency))].filter((value) =>
    data.give_to.some((side) => side.currency === value && side.kind === 'cash'),
  );
  // The currency of a box the person can give from (theirs), else the first foreign one.
  const [currency, setCurrency] = useState<Currency | null>(
    data.give_from.find((side) => side.kind === 'cash' && currencies.includes(side.currency))
      ?.currency ??
      currencies.find((value) => value !== 'toman') ??
      currencies[0] ??
      null,
  );
  const sources = data.give_from.filter((side) => side.currency === currency);
  const [from, setFrom] = useState('');
  // One choice is no choice: a lone box or receiver is picked already.
  const giver =
    sources.find((side) => String(side.id) === from) ??
    (sources.length === 1 ? sources[0] : undefined);
  const receivers = data.give_to.filter(
    (side) =>
      side.currency === currency &&
      side.id !== giver?.id &&
      (giver?.kind === 'cash' || side.kind === 'cash'),
  );
  const [to, setTo] = useState('');
  const receiver =
    receivers.find((side) => String(side.id) === to) ??
    (receivers.length === 1 ? receivers[0] : undefined);
  const [amount, setAmount] = useState<number | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const box = data.holders.flatMap((holder) => holder.boxes).find((item) => item.id === giver?.id);
  const tooMuch = giver !== undefined && amount !== null && amount > giver.available;
  const wrong = fieldErrors(give.error);
  const dirty = amount !== null || rate !== null || note.trim() !== '';

  const pickCurrency = (value: Currency) => {
    setCurrency(value);
    setFrom('');
    setTo('');
  };

  const send = () => {
    setTried(true);
    if (!giver || !receiver || !amount || tooMuch) return;
    give.mutate(
      {
        from: giver.id,
        to: receiver.id,
        amount,
        rate: currency !== 'toman' && rate ? rate : undefined,
        note: note.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(t('cash.give.saved', { name: receiver.holder?.name ?? receiver.title }));
          onClose();
        },
        onError: (error) => {
          if (Object.keys(fieldErrors(error)).length > 0) return;
          toast.error(t(financeError(error)));
        },
      },
    );
  };

  const amountError = tooMuch
    ? t('cash.give.tooMuch', { amount: m.money(giver.available, giver.currency) })
    : wrong.amount
      ? t('cash.give.amountRefused')
      : tried && !amount
        ? t('cash.give.amountNeeded')
        : undefined;

  return (
    <Dialog
      open
      onClose={onClose}
      guard={dirty}
      title={t('cash.give.title')}
      subtitle={t('cash.give.subtitle')}
      closeLabel={t('close')}
      footer={
        <Button
          size="lg"
          shape="rounded"
          className="w-full font-extrabold"
          disabled={give.isPending}
          onClick={send}
        >
          {t('cash.give.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {currencies.length > 1 && (
          <ChoiceGroup
            legend={t('cash.give.currency')}
            hideLegend
            look="trio"
            value={currency}
            onChange={pickCurrency}
            options={currencies.map((value) => ({
              value,
              label: `${t(`currencyMark.${value}`, { defaultValue: '' })} ${t(`currency.${value}`)}`,
            }))}
          />
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <SideSelect
            caption={t('cash.give.fromShort')}
            label={t('cash.give.from')}
            value={giver ? String(giver.id) : ''}
            placeholder={t('cash.give.pickFrom')}
            name={giver ? label(giver) : null}
            detail={giver ? m.money(giver.available, giver.currency) : null}
            error={tried && !giver}
            onChange={(value) => {
              setFrom(value);
              setTo('');
            }}
            options={sources.map((side) => ({ value: String(side.id), label: label(side) }))}
          />
          <Icon name="chevronEnd" size={22} className="text-primary-text" />
          <SideSelect
            caption={t('cash.give.toShort')}
            label={t('cash.give.to')}
            value={receiver ? String(receiver.id) : ''}
            placeholder={t('cash.give.pickTo')}
            name={receiver ? label(receiver) : null}
            detail={null}
            highlight
            disabled={!giver}
            error={Boolean(wrong.to) || (tried && Boolean(giver) && !receiver)}
            onChange={setTo}
            options={receivers.map((side) => ({ value: String(side.id), label: label(side) }))}
          />
        </div>
        {wrong.to && <p className="m-0 text-sm text-danger">{t('cash.give.toRefused')}</p>}
        <AmountField
          label={t('cash.give.amount')}
          size="lg"
          className="text-end text-[26px] font-extrabold"
          trailing={
            currency ? (
              <span className="px-3 text-sm text-text-2">{t(`currency.${currency}`)}</span>
            ) : undefined
          }
          value={amount}
          onChange={setAmount}
          error={amountError}
          hint={
            giver && !amountError
              ? box && box.on_the_way > 0
                ? t('cash.give.availableWaiting', {
                    amount: m.money(giver.available, giver.currency),
                    waiting: m.money(box.on_the_way, giver.currency),
                  })
                : t('cash.give.available', { amount: m.money(giver.available, giver.currency) })
              : undefined
          }
        />
        {currency && currency !== 'toman' && (
          <AmountField
            label={t('cash.give.rate', { unit: t(`currency.${currency}`) })}
            hint={
              rate && amount
                ? t('cash.give.rateValue', { amount: m.toman(rate * amount) })
                : t('cash.give.rateHint')
            }
            value={rate}
            onChange={setRate}
          />
        )}
        <TextAreaField
          label={t('cash.give.note')}
          maxLength={300}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <p className="m-0 flex items-start gap-2 rounded-[14px] bg-info-tint px-4 py-3 text-[13px] leading-6 text-info">
          <Icon name="clock" size={18} className="mt-0.5 flex-none" />
          {receiver
            ? t('cash.give.explain', {
                name: receiver.holder?.name ?? receiver.title,
                giver: giver?.holder?.name ?? giver?.title ?? '',
              })
            : t('cash.give.explainPlain')}
        </p>
      </div>
    </Dialog>
  );
}

/**
 * One side of the handover as the board's card («از · صندوق من · $۹٬۱۰۰»): a native select laid
 * over it picks the box. `highlight`: the receiver, ringed in the brand colour.
 */
function SideSelect({
  caption,
  label,
  value,
  placeholder,
  name,
  detail,
  options,
  onChange,
  highlight = false,
  disabled = false,
  error = false,
}: {
  caption: string;
  label: string;
  value: string;
  placeholder: string;
  name: string | null;
  detail: string | null;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  highlight?: boolean;
  disabled?: boolean;
  error?: boolean;
}) {
  return (
    <label
      className={`relative flex min-h-[84px] min-w-0 flex-col justify-center gap-0.5 rounded-[16px] px-4 py-3 focus-within:outline-2 focus-within:outline-focus ${
        error
          ? 'shadow-[inset_0_0_0_1.5px_var(--danger)]'
          : highlight
            ? 'shadow-[inset_0_0_0_2px_var(--primary)]'
            : 'bg-canvas'
      } ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    >
      <span className="text-[12px] text-text-2">{caption}</span>
      <strong className="truncate text-[15px]">{name ?? placeholder}</strong>
      {detail && <span className="text-[12px] text-text-2 tabular-nums">{detail}</span>}
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
