import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/TextField';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { toast } from '@/lib/toast';
import { toLatinDigits } from '@/lib/text';
import type { CashData, Currency, HandoverOption } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useGiveCash } from '../mutations';

const digitsOnly = (value: string) => value.replace(/[^\d۰-۹٠-٩]/g, '');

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
  const [currency, setCurrency] = useState<Currency | null>(
    currencies.find((value) => value !== 'toman') ?? currencies[0] ?? null,
  );
  const sources = data.give_from.filter((side) => side.currency === currency);
  const [from, setFrom] = useState(sources.length === 1 ? String(sources[0]?.id) : '');
  const giver = sources.find((side) => String(side.id) === from);
  const receivers = data.give_to.filter(
    (side) =>
      side.currency === currency &&
      side.id !== giver?.id &&
      (giver?.kind === 'cash' || side.kind === 'cash'),
  );
  const [to, setTo] = useState('');
  const receiver = receivers.find((side) => String(side.id) === to);
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [note, setNote] = useState('');
  const number = Number(toLatinDigits(amount));
  const box = data.holders.flatMap((holder) => holder.boxes).find((item) => item.id === giver?.id);
  const available = giver?.available ?? null;
  const tooMuch = available !== null && number > available;
  const wrong = fieldErrors(give.error);
  const valid = giver && receiver && Number.isInteger(number) && number > 0 && !tooMuch;

  const pickCurrency = (value: Currency) => {
    setCurrency(value);
    const mine = data.give_from.filter((side) => side.currency === value);
    setFrom(mine.length === 1 ? String(mine[0]?.id) : '');
    setTo('');
  };

  const send = () => {
    if (!giver || !receiver) return;
    const perUnit = Number(toLatinDigits(rate));
    give.mutate(
      {
        from: giver.id,
        to: receiver.id,
        amount: number,
        rate: currency !== 'toman' && perUnit > 0 ? perUnit : undefined,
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
    ? t('cash.give.tooMuch', { amount: m.money(available, giver?.currency ?? 'usd') })
    : wrong.amount
      ? t('cash.give.amountRefused')
      : undefined;

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('cash.give.title')}
      subtitle={t('cash.give.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button disabled={give.isPending || !valid} onClick={send}>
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
          value={from}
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
          value={to}
          onChange={setTo}
          disabled={!giver}
          error={wrong.to ? t('cash.give.toRefused') : undefined}
          options={[
            { value: '', label: t('cash.give.pickTo') },
            ...receivers.map((side) => ({ value: String(side.id), label: label(side) })),
          ]}
        />
        <TextField
          label={t('cash.give.amount')}
          inputMode="numeric"
          dir="ltr"
          value={amount}
          onChange={(event) => setAmount(digitsOnly(event.target.value))}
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
          <TextField
            label={t('cash.give.rate', { unit: t(`currency.${currency}`) })}
            hint={
              Number(toLatinDigits(rate)) > 0 && number > 0
                ? t('cash.give.rateValue', {
                    amount: m.toman(Number(toLatinDigits(rate)) * number),
                  })
                : t('cash.give.rateHint')
            }
            inputMode="numeric"
            dir="ltr"
            value={rate}
            onChange={(event) => setRate(digitsOnly(event.target.value))}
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
