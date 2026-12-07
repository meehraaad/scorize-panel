import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { TextAreaField } from '@/components/ui/Choices';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { Account, SetupCandidate, SetupDirection, SmsReading, SmsSetup } from '../../api';
import { financeError } from '../../errors';
import { useFinanceFormat } from '../../format';
import { useSetupActivate, useSetupSamples } from '../../mutations';
import { SetupTemplateMaker } from './SetupTemplateMaker';

const DIRECTIONS: readonly SetupDirection[] = ['in', 'out'];
const MAX_SAMPLE = 1000;

/**
 * The popup's last step: one deposit and one withdrawal message, pasted from the bank's SMS. Each is
 * read with the templates already stored; when one template reads both it is used (the account gets
 * its own copy), and when none does the template is made right here from the two messages. The texts
 * are the holder's own: kept for this setup only, cleared by the server 30 days after activation.
 */
export function SetupSamples({ setup, account }: { setup: SmsSetup; account: Account }) {
  const { t } = useTranslation('finance');
  const save = useSetupSamples(account.id);
  const [texts, setTexts] = useState<Record<SetupDirection, string>>({
    in: setup.samples.in ?? '',
    out: setup.samples.out ?? '',
  });
  const saved = (key: SetupDirection) => setup.samples[key] ?? '';
  const dirty = DIRECTIONS.some((key) => texts[key].trim() !== saved(key).trim());
  const both = Boolean(setup.samples.in && setup.samples.out) && !dirty;
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const check = () => {
    const sent = { in: texts.in.trim(), out: texts.out.trim() };
    save.mutate(
      { version: setup.version, ...sent },
      {
        onError: failed,
        // The server saves the text normalised (digits, spacing): take that as the saved text, but
        // only where the box still holds what was sent, so edits made meanwhile survive.
        onSuccess: (state) =>
          setTexts((now) => ({
            in: now.in.trim() === sent.in ? (state.samples.in ?? '') : now.in,
            out: now.out.trim() === sent.out ? (state.samples.out ?? '') : now.out,
          })),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[12px] leading-6 text-text-2">{t('devices.setup.samples.privacy')}</p>
      {DIRECTIONS.map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <TextAreaField
            label={t(`devices.setup.samples.${key}`)}
            hint={t(`devices.setup.samples.${key}Hint`)}
            rows={4}
            maxLength={MAX_SAMPLE}
            dir="auto"
            value={texts[key]}
            onChange={(event) => setTexts((now) => ({ ...now, [key]: event.target.value }))}
          />
          {!dirty && setup.samples[key] && (
            <ReadLine
              reading={
                setup.read[key]?.reading ??
                setup.candidates.find((item) => item.fits[key])?.readings[key] ??
                null
              }
            />
          )}
        </div>
      ))}
      <Button
        variant={both ? 'outline' : 'primary'}
        shape="rounded"
        className="self-start"
        disabled={!dirty || save.isPending || (!texts.in.trim() && !texts.out.trim())}
        onClick={check}
      >
        {t('devices.setup.samples.check')}
      </Button>

      {both && <Outcome setup={setup} account={account} />}
    </div>
  );
}

/** What the stored templates read of one pasted message, or that none does. */
function ReadLine({ reading }: { reading: SmsReading | null }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  if (!reading)
    return (
      <Chip tone="warn" small>
        {t('devices.setup.samples.unread')}
      </Chip>
    );
  return (
    <p
      role="status"
      className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-good-tint px-3 py-2 text-[13px] leading-6 text-good"
    >
      <Icon name="check" size={16} className="flex-none" />
      <span className="font-semibold">
        {t(reading.direction === 'out' ? 'templates.out' : 'templates.in')}
      </span>
      <span className="tabular-nums">{m.toman(reading.amount)}</span>
      <span className="tabular-nums">•••• {f.digits(reading.card_tail)}</span>
    </p>
  );
}

/** After both samples are saved: the template in use, the ones to pick from, or the maker. */
function Outcome({ setup, account }: { setup: SmsSetup; account: Account }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const activate = useSetupActivate(account.id);
  const full = setup.candidates.filter((item) => item.fits.in && item.fits.out);
  const [picked, setPicked] = useState<number | null>(null);
  const [making, setMaking] = useState(false);
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const active = setup.template;
  const done =
    active !== null &&
    setup.activated_at !== null &&
    setup.read.in !== null &&
    setup.read.out !== null;
  // Two equally good templates: nothing is chosen for the holder.
  const chosen = picked ?? (setup.tied ? null : (full[0]?.template.id ?? null));

  if (done)
    return (
      <div className="flex flex-col gap-3">
        <Notice tone="success">{t('devices.setup.samples.active', { name: active.name })}</Notice>
        {setup.live ? (
          <Notice tone="success">
            {t('devices.setup.samples.live', {
              direction: t(setup.live.direction === 'out' ? 'templates.out' : 'templates.in'),
              amount: m.toman(setup.live.amount),
              when: f.timeAgo(setup.live.received_at),
            })}
          </Notice>
        ) : (
          <p className="m-0 flex items-center gap-2 text-sm text-text-2" role="status">
            <Icon name="clock" size={18} className="flex-none" />
            {setup.phone.connected
              ? t('devices.setup.samples.waiting')
              : t('devices.setup.samples.noPhone')}
          </p>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      {full.length > 0 && !making ? (
        <>
          <p className="m-0 text-sm leading-7 font-semibold">
            {t(setup.tied ? 'devices.setup.samples.tied' : 'devices.setup.samples.matched')}
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {full.map((item) => (
              <Choice
                key={item.template.id}
                item={item}
                checked={chosen === item.template.id}
                onPick={() => setPicked(item.template.id)}
              />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              shape="rounded"
              disabled={chosen === null || activate.isPending}
              onClick={() =>
                chosen !== null &&
                activate.mutate(
                  { version: setup.version, template: chosen },
                  {
                    onSuccess: () => toast.success(t('devices.setup.samples.activated')),
                    onError: failed,
                  },
                )
              }
            >
              {t('devices.setup.samples.use')}
            </Button>
            <Button variant="quiet" onClick={() => setMaking(true)}>
              {t('devices.setup.samples.makeOwn')}
            </Button>
          </div>
        </>
      ) : (
        <SetupTemplateMaker setup={setup} account={account} />
      )}
    </div>
  );
}

function Choice({
  item,
  checked,
  onPick,
}: {
  item: SetupCandidate;
  checked: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('finance');
  return (
    <li>
      <label
        className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 ${
          checked
            ? 'bg-tint shadow-[inset_0_0_0_2px_var(--primary)]'
            : 'shadow-[inset_0_0_0_1px_var(--line-2)]'
        }`}
      >
        <input type="radio" name="setup-template" checked={checked} onChange={onPick} />
        <span className="min-w-0 flex-1 font-semibold">{item.template.name}</span>
        <Chip tone={item.template.account === null ? 'neutral' : 'info'} small>
          {t(
            item.template.account === null
              ? 'devices.setup.samples.shared'
              : 'devices.setup.samples.own',
          )}
        </Chip>
      </label>
    </li>
  );
}
