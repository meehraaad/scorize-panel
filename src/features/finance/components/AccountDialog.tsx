import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColleagueSearch } from '@/components/tasks/ColleagueSearch';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/TextField';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { useUser } from '@/lib/auth/session';
import type { Colleague } from '@/lib/tasks/api';
import { toast } from '@/lib/toast';
import {
  CARD_TONES,
  CURRENCY_CODE,
  type Account,
  type AccountKind,
  type CardTone,
  type Currency,
} from '../api';
import { TONE_CLASS } from '../cardTone';
import { financeError } from '../errors';
import { useEditAccount, useNewAccount, type AccountWrite } from '../mutations';

const KINDS: readonly AccountKind[] = ['account', 'cash'];
const CURRENCIES = Object.keys(CURRENCY_CODE) as Currency[];

/**
 * A new receiving account, or an account's details. Django checks the card (Luhn) and the IBAN
 * (IR, mod 97) and says which field is wrong. Kind, currency and the holder are for managers of
 * every account only (`manager`); a full card number is sent only when it changed, since others see
 * it masked. The holder is who owns the money and decides on it (handovers, receipts): a box made
 * for a colleague names them, else it would be the maker's.
 */
export default function AccountDialog({
  account,
  manager,
  onClose,
}: {
  account: Account | null;
  /** Holds `can_manage_all_wallet`: may set the kind and the currency. */
  manager: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const create = useNewAccount();
  const edit = useEditAccount();
  const save = account ? edit : create;
  const [title, setTitle] = useState(account?.title ?? '');
  const [holder, setHolder] = useState(account?.holder_name ?? '');
  const [card, setCard] = useState(account?.card_number ?? '');
  const [iban, setIban] = useState(account?.iban ?? '');
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? 'account');
  const [currency, setCurrency] = useState<Currency>(account?.currency ?? 'toman');
  const [description, setDescription] = useState(account?.description ?? '');
  const [color, setColor] = useState<CardTone | ''>(account?.color ?? '');
  const colorName = useId();
  // The colleague search never lists the asker: offer «خودم» first, on focus.
  const me = useUser().staff;
  const self: Colleague[] = me
    ? [{ id: me.id, name: me.full_name, role: t('accountDialog.me') }]
    : [];
  const [owner, setOwner] = useState<Colleague[]>(
    account ? [{ id: account.manager.id, name: account.manager.name, role: '' }] : [],
  );
  // Django's field messages aren't translated: each wrong field gets the panel's own words.
  const wrong = fieldErrors(save.error);
  const errors = Object.fromEntries(
    Object.keys(wrong).map((field) => [
      field,
      t(`accountDialog.errors.${field}`, { defaultValue: t('accountDialog.errors.other') }),
    ]),
  ) as Record<string, string | undefined>;

  const submit = () => {
    const body: AccountWrite = { title: title.trim(), holder_name: holder.trim(), description };
    if (color !== (account?.color ?? '')) body.color = color;
    if (card !== (account?.card_number ?? '')) body.card_number = card.trim() || null;
    if (iban !== (account?.iban ?? '')) body.iban = iban.trim() || null;
    if (manager) {
      body.kind = kind;
      body.currency = currency;
      const picked = owner[0];
      if (picked && picked.id !== account?.manager.id) body.manager = picked.id;
    }
    const done = {
      onSuccess: () => {
        toast.success(t(account ? 'accounts.saved' : 'accounts.created'));
        onClose();
      },
      onError: (error: unknown) => {
        if (Object.keys(fieldErrors(error)).length === 0) toast.error(t(financeError(error)));
      },
    };
    if (account) edit.mutate({ id: account.id, ...body }, done);
    else create.mutate(body, done);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t(account ? 'accountDialog.editTitle' : 'accountDialog.newTitle')}
      subtitle={t('accountDialog.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button disabled={save.isPending || !title.trim() || !holder.trim()} onClick={submit}>
            {t('accountDialog.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={t('accountDialog.title')}
          hint={t('accountDialog.titleHint')}
          maxLength={64}
          value={title}
          error={errors.title}
          onChange={(event) => setTitle(event.target.value)}
        />
        {manager && (
          <ColleagueSearch
            label={t('accountDialog.owner')}
            hint={t('accountDialog.ownerHint')}
            picked={owner}
            suggested={self}
            error={errors.manager}
            onChange={(picked) => {
              setOwner(picked);
              // A new box for a colleague usually carries their name.
              const name = picked[0]?.name;
              if (name && !holder.trim()) setHolder(name);
            }}
          />
        )}
        <TextField
          label={t('accountDialog.holder')}
          maxLength={64}
          value={holder}
          error={errors.holder_name}
          onChange={(event) => setHolder(event.target.value)}
        />
        {manager && (
          <ChoiceGroup
            legend={t('accountDialog.kind')}
            look="duo"
            value={kind}
            onChange={setKind}
            options={KINDS.map((value) => ({ value, label: t(`accountDialog.kinds.${value}`) }))}
          />
        )}
        {kind === 'account' && (
          <>
            <TextField
              label={t('accountDialog.card')}
              dir="ltr"
              latinDigits
              inputMode="numeric"
              autoComplete="off"
              maxLength={40}
              value={card}
              error={errors.card_number}
              onChange={(event) => setCard(event.target.value)}
            />
            <TextField
              label={t('accountDialog.iban')}
              dir="ltr"
              latinDigits
              autoComplete="off"
              maxLength={60}
              value={iban}
              error={errors.iban}
              onChange={(event) => setIban(event.target.value)}
            />
          </>
        )}
        {manager && (
          <SelectField
            label={t('accountDialog.currency')}
            value={currency}
            onChange={setCurrency}
            error={errors.currency}
            options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
          />
        )}
        {kind === 'account' && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-[15px] font-medium">{t('accountDialog.color')}</legend>
            <div className="flex flex-wrap gap-2">
              <label className="flex h-11 cursor-pointer items-center rounded-full px-4 text-sm shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:bg-hero has-checked:text-on-hero has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-focus">
                <input
                  type="radio"
                  name={colorName}
                  className="sr-only"
                  checked={color === ''}
                  onChange={() => setColor('')}
                />
                {t('accountDialog.colorAuto')}
              </label>
              {CARD_TONES.map((tone) => (
                <label
                  key={tone}
                  title={t(`accountDialog.colors.${tone}`)}
                  className={`size-11 cursor-pointer rounded-full ring-offset-2 ring-offset-surface has-checked:ring-2 has-checked:ring-text has-focus-visible:outline-2 has-focus-visible:outline-focus ${TONE_CLASS[tone]}`}
                >
                  <input
                    type="radio"
                    name={colorName}
                    className="sr-only"
                    aria-label={t(`accountDialog.colors.${tone}`)}
                    checked={color === tone}
                    onChange={() => setColor(tone)}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <TextAreaField
          label={t('accountDialog.description')}
          rows={2}
          maxLength={1000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {errors.sellable && <p className="m-0 text-sm text-danger">{errors.sellable}</p>}
      </div>
    </Dialog>
  );
}
