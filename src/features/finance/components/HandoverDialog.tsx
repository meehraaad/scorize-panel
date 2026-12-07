import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { AmountField } from '@/components/ui/AmountField';
import { Icon } from '@/components/ui/Icon';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { CashData, Currency, HandoverOption } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useGiveCash } from '../mutations';
import { liveSuggestion } from '../liveRates';
import { liveRatesQuery } from '../settingsApi';

/** «صندوق دفتر · سارا رضایی»: a box by its title and holder. */
function useSideLabel() {
  const { t } = useTranslation('finance');
  return (side: HandoverOption) =>
    side.holder ? t('cash.side', { title: side.title, name: side.holder.name }) : side.title;
}

/**
 * «انتقال» (canvas board 7): from any wallet the person may give from (theirs, or any for finance)
 * to any other active one, cash box or bank account. In one currency, one amount, never above what
 * the giver can still hand over, and an optional rate for the record; between two currencies (dollars
 * sold for tomans) also what arrived, in the receiver's unit. It waits for the receiver to accept,
 * except between two of the person's own wallets, where it moves at once. Django: `handovers/` POST.
 */
export default function HandoverDialog({ data, onClose }: { data: CashData; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const label = useSideLabel();
  const me = useUser().staff?.id;
  const give = useGiveCash();
  const unit = (currency: Currency) => t(`currency.${currency}`);
  const named = (side: HandoverOption) => `${label(side)} · ${unit(side.currency)}`;
  const sources = data.give_from;
  const [from, setFrom] = useState('');
  // One choice is no choice: a lone wallet or receiver is picked already.
  const giver =
    sources.find((side) => String(side.id) === from) ??
    (sources.length === 1 ? sources[0] : undefined);
  const receivers = data.give_to.filter((side) => side.id !== giver?.id);
  const [to, setTo] = useState('');
  const receiver =
    receivers.find((side) => String(side.id) === to) ??
    (receivers.length === 1 ? receivers[0] : undefined);
  const exchange =
    giver !== undefined && receiver !== undefined && giver.currency !== receiver.currency;
  // Django's `answerer`: between two of my own wallets no one else is asked, so it moves at once.
  const own = me !== undefined && giver?.holder?.id === me && receiver?.holder?.id === me;
  const [amount, setAmount] = useState<number | null>(null);
  const [received, setReceived] = useState<number | null>(null);
  // The rate starts from today's live one (the bubble's, only while current), until the user types
  // their own. It is kept as first read: a later read of the rates never changes the form under
  // the user. Another currency starts again.
  const [typedRate, setTypedRate] = useState<number | null | undefined>(undefined);
  const live = useQuery(liveRatesQuery);
  const f = useFormat();
  const currency = giver?.currency ?? null;
  const [suggested, setSuggested] = useState<{
    currency: Currency | null;
    rate: ReturnType<typeof liveSuggestion>;
  }>({ currency: null, rate: null });
  if (currency !== suggested.currency) {
    setSuggested({ currency, rate: currency ? liveSuggestion(live.data, currency) : null });
    setTypedRate(undefined);
  } else if (currency && suggested.rate === null) {
    // The rates came after the currency was picked.
    const next = liveSuggestion(live.data, currency);
    if (next) setSuggested({ currency, rate: next });
  }
  const liveRate = suggested.rate?.toman ?? null;
  const rate = typedRate === undefined ? liveRate : typedRate;
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const box = data.holders.flatMap((holder) => holder.boxes).find((item) => item.id === giver?.id);
  const tooMuch = giver !== undefined && amount !== null && amount > giver.available;
  const wrong = fieldErrors(give.error);
  // The live rate filled in is not the user's change.
  const dirty =
    amount !== null ||
    received !== null ||
    (typedRate !== undefined && typedRate !== null) ||
    note.trim() !== '';
  // Tomans per unit, as the two amounts say it (one side in tomans).
  const impliedRate =
    exchange && amount && received
      ? giver.currency === 'toman'
        ? { rate: Math.round(amount / received), currency: receiver.currency }
        : receiver.currency === 'toman'
          ? { rate: Math.round(received / amount), currency: giver.currency }
          : null
      : null;

  const send = () => {
    setTried(true);
    if (!giver || !receiver || !amount || tooMuch || (exchange && !received)) return;
    give.mutate(
      {
        from: giver.id,
        to: receiver.id,
        amount,
        received: exchange && received ? received : undefined,
        rate: !exchange && giver.currency !== 'toman' && rate ? rate : undefined,
        note: note.trim() || undefined,
      },
      {
        onSuccess: (done) => {
          toast.success(
            done.state === 'accepted'
              ? t('cash.give.moved')
              : t('cash.give.saved', { name: receiver.holder?.name ?? receiver.title }),
          );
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
            options={sources.map((side) => ({ value: String(side.id), label: named(side) }))}
          />
          <Icon name="chevronEnd" size={22} className="text-primary-text" />
          <SideSelect
            caption={t('cash.give.toShort')}
            label={t('cash.give.to')}
            value={receiver ? String(receiver.id) : ''}
            placeholder={t('cash.give.pickTo')}
            name={receiver ? label(receiver) : null}
            detail={receiver ? unit(receiver.currency) : null}
            highlight
            disabled={!giver}
            error={Boolean(wrong.to) || (tried && Boolean(giver) && !receiver)}
            onChange={setTo}
            options={receivers.map((side) => ({ value: String(side.id), label: named(side) }))}
          />
        </div>
        {wrong.to && <p className="m-0 text-sm text-danger">{t('cash.give.toRefused')}</p>}
        <AmountField
          label={t('cash.give.amount')}
          size="lg"
          className="text-end text-[26px] font-extrabold"
          trailing={
            giver ? (
              <span className="px-3 text-sm text-text-2">{unit(giver.currency)}</span>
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
        {exchange && (
          <AmountField
            label={t('cash.give.received', { unit: unit(receiver.currency) })}
            size="lg"
            className="text-end text-[26px] font-extrabold"
            trailing={<span className="px-3 text-sm text-text-2">{unit(receiver.currency)}</span>}
            value={received}
            onChange={setReceived}
            error={
              wrong.received || (tried && !received) ? t('cash.give.receivedNeeded') : undefined
            }
            hint={
              impliedRate
                ? t('cash.give.impliedRate', {
                    unit: unit(impliedRate.currency),
                    rate: m.toman(impliedRate.rate),
                  })
                : t('cash.give.receivedHint')
            }
          />
        )}
        {giver && !exchange && giver.currency !== 'toman' && (
          <AmountField
            label={t('cash.give.rate', { unit: unit(giver.currency) })}
            hint={[
              typedRate === undefined && liveRate !== null && suggested.rate
                ? t('cash.give.rateLive', { when: f.dateTime(suggested.rate.at) })
                : null,
              rate && amount
                ? t('cash.give.rateValue', { amount: m.toman(rate * amount) })
                : t('cash.give.rateHint'),
            ]
              .filter(Boolean)
              .join(' · ')}
            value={rate}
            onChange={setTypedRate}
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
          <Icon name={own ? 'check' : 'clock'} size={18} className="mt-0.5 flex-none" />
          {own
            ? t('cash.give.explainOwn')
            : receiver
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
