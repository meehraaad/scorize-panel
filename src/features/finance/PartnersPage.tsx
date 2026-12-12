import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { Currency } from './api';
import { SideCard } from './components/AccountParts';
import { MonthPill } from './components/MonthPill';
import { middleOf, thisMonth } from './monthValue';
import { CURRENCY_TINT } from './currencyTint';
import { financeError } from './errors';
import { partnersQuery, type Partner } from './nextApi';
import { useEditPartner, useNewPartner, useNewShares } from './nextMutations';
import { parsePercent } from './percent';

const CURRENCIES: readonly Currency[] = ['usd', 'toman', 'eur', 'cad', 'pound'];
const ROLES: readonly Partner['role'][] = ['founder', 'partner', 'investor'];

/**
 * «شرکا و سهم‌ها» (mockup «صفحه‌های تازه»): who shares the profit, in which currencies they want it,
 * and each one's percent from a month on (a set summing to 100; closed months keep theirs). Owners
 * (`can_close_month`) change them; the reports key reads. Django: `partners/`, `partners/shares/`.
 */
export default function PartnersPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data } = useSuspenseQuery(partnersQuery);
  const [editing, setEditing] = useState<Partner | 'new' | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const latest = data.shares.find((share) => share.starts <= today)?.starts;
  const nowShare = (id: number) =>
    data.shares.find((share) => share.starts === latest && share.partner === id)?.percent;
  const starts = [...new Set(data.shares.map((share) => share.starts))];
  const name = (id: number) => data.partners.find((partner) => partner.id === id)?.name ?? '';

  return (
    <PageStack>
      <PageHeader
        title={t('partners.title')}
        subtitle={t('partners.subtitle')}
        actions={
          data.may_change && (
            <Button onClick={() => setEditing('new')}>+ {t('partners.add')}</Button>
          )
        }
      />
      {data.partners.length === 0 ? (
        <p className="m-0 text-sm text-text-2">{t('partners.none')}</p>
      ) : (
        <ul className="m-0 grid list-none gap-3.5 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {data.partners.map((partner) => {
            const share = Number(nowShare(partner.id) ?? 0);
            return (
              <li
                key={partner.id}
                className={`flex flex-col gap-3.5 rounded-[22px] border border-hair bg-surface p-[18px] ${partner.is_active ? '' : 'opacity-60'}`}
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-11 items-center justify-center rounded-full bg-hero font-extrabold text-on-hero"
                  >
                    {partner.name.slice(0, 1)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <strong className="truncate">{partner.name}</strong>
                    <span className="text-[12px] text-text-2">
                      {t(`partners.role.${partner.role}`)}
                    </span>
                  </span>
                  <strong className="text-xl text-primary-text tabular-nums">
                    {share ? t('percent', { n: f.number(share) }) : t('partners.noShare')}
                  </strong>
                </div>
                <div className="h-1.5 rounded-full bg-track" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${String(share)}%` }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] text-text-2">{t('partners.preference')}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {partner.preference.map((leg) => (
                      <span
                        key={leg.currency}
                        className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${CURRENCY_TINT[leg.currency]}`}
                      >
                        {t('currencyShare', {
                          currency: t(`currency.${leg.currency}`),
                          n: f.number(leg.share),
                        })}
                      </span>
                    ))}
                  </span>
                </div>
                {data.may_change && (
                  <Button variant="outline" shape="rounded" onClick={() => setEditing(partner)}>
                    {t('partners.edit')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-start gap-5">
        {data.may_change && data.partners.some((partner) => partner.is_active) && (
          <div className="min-w-0 flex-[999_1_560px]">
            <NewShares
              partners={data.partners.filter((partner) => partner.is_active)}
              current={nowShare}
            />
          </div>
        )}
        <div className="flex-[1_1_340px]">
          <SideCard title={t('partners.history')}>
            <ul className="m-0 flex list-none flex-col p-0">
              {starts.map((start) => (
                <li
                  key={start}
                  className="flex flex-col gap-1 border-t border-hair py-3 first:border-t-0"
                >
                  <strong className="text-sm">
                    {t('partners.fromMonth', { month: f.monthYear(`${start}T12:00:00`) })}
                  </strong>
                  <span className="text-[13px] text-text-2">
                    {data.shares
                      .filter((share) => share.starts === start)
                      .map((share) => `${name(share.partner)} ${f.number(Number(share.percent))}`)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
            {!data.may_change && (
              <p className="m-0 text-[12px] text-text-2">{t('partners.readOnly')}</p>
            )}
          </SideCard>
        </div>
      </div>
      {editing && (
        <PartnerDialog
          partner={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </PageStack>
  );
}

function NewShares({
  partners,
  current,
}: {
  partners: Partner[];
  current: (id: number) => string | undefined;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const save = useNewShares();
  const [month, setMonth] = useState(thisMonth());
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      partners.map((partner) => [partner.id, String(Number(current(partner.id) ?? 0))]),
    ),
  );
  const entries = partners.map((partner) => {
    const value = values[partner.id] ?? '0';
    return { partner, value, hundredths: parsePercent(value) };
  });
  const shares = entries.flatMap(({ partner, hundredths }) =>
    hundredths === null ? [] : [{ partner: partner.id, hundredths }],
  );
  const sum = shares.reduce((total, share) => total + share.hundredths, 0);
  const ready = shares.length === entries.length && sum === 10_000;
  return (
    <SideCard
      title={t('partners.newShares')}
      action={<MonthPill value={month} onChange={(value) => setMonth(value ?? thisMonth())} />}
    >
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {entries.map(({ partner, value, hundredths }) => (
          <li key={partner.id} className="flex items-center gap-3.5">
            <span className="flex-1 font-bold">{partner.name}</span>
            <span className="w-32">
              <TextField
                label={partner.name}
                hideLabel
                inputMode="decimal"
                dir="ltr"
                value={value}
                error={hundredths === null ? t('partners.invalidShare') : undefined}
                onChange={(event) =>
                  setValues((old) => ({ ...old, [partner.id]: event.target.value }))
                }
                trailing={<span className="px-2 text-text-2">٪</span>}
              />
            </span>
          </li>
        ))}
      </ul>
      <div
        className={`flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${
          ready ? 'bg-good-tint text-good' : 'bg-warn-tint text-warn'
        }`}
      >
        <span>{t('partners.sum')}</span>
        <span className="tabular-nums">{t('percent', { n: f.number(sum / 100) })}</span>
      </div>
      <p className="m-0 text-[12px] leading-6 text-text-2">{t('partners.sumHint')}</p>
      <Button
        variant="dark"
        size="lg"
        shape="rounded"
        className="w-full font-extrabold"
        disabled={!ready || save.isPending}
        onClick={() => {
          if (!ready) return;
          save.mutate(
            {
              starts: month,
              shares: shares.map(({ partner, hundredths }) => ({
                partner,
                percent: String(hundredths / 100),
              })),
            },
            {
              onSuccess: () => toast.success(t('partners.sharesSaved')),
              onError: (error) => toast.error(t(financeError(error))),
            },
          );
        }}
      >
        {t('partners.saveShares')}
      </Button>
      <span className="sr-only">{f.monthYear(middleOf(month))}</span>
    </SideCard>
  );
}

function PartnerDialog({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const create = useNewPartner();
  const edit = useEditPartner();
  const [name, setName] = useState(partner?.name ?? '');
  const [role, setRole] = useState<Partner['role']>(partner?.role ?? 'partner');
  const [active, setActive] = useState(partner?.is_active ?? true);
  const [legs, setLegs] = useState<Partner['preference']>(
    partner?.preference.length ? partner.preference : [{ currency: 'usd', share: 100 }],
  );
  const sum = legs.reduce((total, leg) => total + leg.share, 0);
  const pending = create.isPending || edit.isPending;
  const done = {
    onSuccess: () => {
      toast.success(t('partners.saved'));
      onClose();
    },
    onError: (error: unknown) => toast.error(t(financeError(error))),
  };
  const send = () => {
    const body = { name: name.trim(), role, preference: legs };
    if (partner) edit.mutate({ id: partner.id, ...body, is_active: active }, done);
    else create.mutate(body, done);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={partner ? t('partners.dialogEdit', { name: partner.name }) : t('partners.dialogNew')}
      closeLabel={t('close')}
      footer={
        <Button
          size="lg"
          shape="rounded"
          className="w-full font-extrabold"
          disabled={!name.trim() || sum !== 100 || pending}
          onClick={send}
        >
          {t('partners.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={t('partners.name')}
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <ChoiceGroup
          legend={t('partners.roleLabel')}
          look="trio"
          value={role}
          onChange={setRole}
          options={ROLES.map((value) => ({ value, label: t(`partners.role.${value}`) }))}
        />
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2 text-[15px] font-medium">{t('partners.legs')}</legend>
          {legs.map((leg, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="flex-1">
                <SelectField
                  label={t('partners.preference')}
                  hideLabel
                  value={leg.currency}
                  onChange={(value) =>
                    setLegs((old) =>
                      old.map((item, at) => (at === index ? { ...item, currency: value } : item)),
                    )
                  }
                  options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
                />
              </div>
              <span className="w-28">
                <TextField
                  label={t('partners.preference')}
                  hideLabel
                  inputMode="numeric"
                  dir="ltr"
                  value={String(leg.share)}
                  onChange={(event) =>
                    setLegs((old) =>
                      old.map((item, at) =>
                        at === index ? { ...item, share: Number(event.target.value) || 0 } : item,
                      ),
                    )
                  }
                  trailing={<span className="px-2 text-text-2">٪</span>}
                />
              </span>
              {legs.length > 1 && (
                <IconButton
                  icon="close"
                  tone="muted"
                  aria-label={t('cancel')}
                  onClick={() => setLegs((old) => old.filter((_, at) => at !== index))}
                />
              )}
            </div>
          ))}
          {legs.length < CURRENCIES.length && (
            <Button
              variant="quiet"
              className="self-start"
              onClick={() =>
                setLegs((old) => [
                  ...old,
                  {
                    currency:
                      CURRENCIES.find((value) => !old.some((leg) => leg.currency === value)) ??
                      'toman',
                    share: 0,
                  },
                ])
              }
            >
              + {t('partners.addLeg')}
            </Button>
          )}
          {sum !== 100 && <p className="m-0 text-sm text-warn">{t('partners.legsSum')}</p>}
        </fieldset>
        {partner && <Switch label={t('partners.active')} checked={active} onChange={setActive} />}
      </div>
    </Dialog>
  );
}
