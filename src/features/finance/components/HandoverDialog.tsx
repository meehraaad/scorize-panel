import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { AmountField } from '@/components/ui/AmountField';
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
        <>
          <Button disabled={give.isPending} onClick={send}>
            {t('cash.give.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {currencies.length > 1 && (
          <ChoiceGroup
            legend={t('cash.give.currency')}
            hideLegend
            look="segmented"
            value={currency}
            onChange={pickCurrency}
            options={currencies.map((value) => ({ value, label: t(`currency.${value}`) }))}
          />
        )}
        <SelectField
          label={t('cash.give.from')}
          value={giver ? String(giver.id) : ''}
          error={tried && !giver ? t('cash.give.pickFrom') : undefined}
          onChange={(value) => {
            setFrom(value);
            setTo('');
          }}
          options={[
            { value: '', label: t('cash.give.pickFrom') },
            ...sources.map((side) => ({ value: String(side.id), label: label(side) })),
          ]}
        />
        <SelectField
          label={t('cash.give.to')}
          value={receiver ? String(receiver.id) : ''}
          onChange={setTo}
          disabled={!giver}
          error={
            wrong.to
              ? t('cash.give.toRefused')
              : tried && giver && !receiver
                ? t('cash.give.pickTo')
                : undefined
          }
          options={[
            { value: '', label: t('cash.give.pickTo') },
            ...receivers.map((side) => ({ value: String(side.id), label: label(side) })),
          ]}
        />
        <AmountField
          label={t('cash.give.amount')}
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
        <p className="m-0 text-sm leading-6 text-text-2">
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
