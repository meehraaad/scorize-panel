import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/TextField';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { toast } from '@/lib/toast';
import { CURRENCY_CODE, expenseAccountsQuery, type Currency, type ExpenseCategory } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useSaveRecurring } from '../mutations';
import { CategoryPicker } from './CategoryPicker';

const CURRENCIES = Object.keys(CURRENCY_CODE) as Currency[];
const DAYS = Array.from({ length: 29 }, (_, index) => index + 1);

/**
 * «پرداخت تکراری تازه» (design board «دریافتنی و پرداختنی»): a payment the company makes every month
 * on the same day (rent on the 5th, servers on the 15th), listed as due each month until its
 * expense is booked. A manager of all expenses adds it; the account is only the pay form's first
 * choice.
 */
export default function RecurringDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const accounts = useQuery(expenseAccountsQuery);
  const save = useSaveRecurring();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<Currency>('toman');
  const [day, setDay] = useState('1');
  const [wallet, setWallet] = useState('');
  const [tried, setTried] = useState(false);
  const wrong = fieldErrors(save.error);
  const options = (accounts.data?.results ?? []).filter(
    (item) => item.bookable && item.currency === currency,
  );
  const send = () => {
    setTried(true);
    if (!title.trim() || !category || !amount) return;
    save.mutate(
      {
        title: title.trim(),
        category,
        amount,
        currency,
        day: Number(day),
        wallet: wallet ? Number(wallet) : null,
        is_active: true,
      },
      {
        onSuccess: () => {
          toast.success(t('recurring.created'));
          onClose();
        },
        onError: (error) => {
          if (Object.keys(fieldErrors(error)).length === 0) toast.error(t(financeError(error)));
        },
      },
    );
  };
  return (
    <Dialog
      open
      onClose={onClose}
      guard={Boolean(title || amount)}
      title={t('recurring.title')}
      subtitle={t('recurring.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button disabled={save.isPending} onClick={send}>
            {t('recurring.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={t('recurring.name')}
          hint={t('recurring.nameHint')}
          maxLength={120}
          value={title}
          error={tried && !title.trim() ? t('expense.errors.title') : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <AmountField
            label={t('recurring.amount')}
            value={amount}
            error={(tried && !amount) || wrong.amount ? t('expense.errors.amount') : undefined}
            onChange={setAmount}
          />
          <SelectField
            label={t('recurring.currency')}
            value={currency}
            onChange={(value) => {
              setCurrency(value);
              setWallet('');
            }}
            options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t('recurring.day')}
            hint={t('recurring.dayHint')}
            value={day}
            error={wrong.day ? t('recurring.dayHint') : undefined}
            onChange={setDay}
            options={DAYS.map((value) => ({
              value: String(value),
              label: t('recurring.dayOption', { day: value }),
            }))}
          />
          <SelectField
            label={t('recurring.account')}
            value={wallet}
            error={wrong.wallet ? t('recurring.accountWrong') : undefined}
            onChange={setWallet}
            options={[
              { value: '', label: t('recurring.anyAccount') },
              ...options.map((item) => ({ value: String(item.id), label: m.account(item) })),
            ]}
          />
        </div>
        <CategoryPicker
          legend={t('expense.category')}
          value={category}
          onChange={setCategory}
          error={tried && !category ? t('expense.errors.category') : undefined}
        />
      </div>
    </Dialog>
  );
}
