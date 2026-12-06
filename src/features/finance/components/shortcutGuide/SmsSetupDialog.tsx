import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  shortcutHref,
  shortcutReadyQuery,
  smsSetupQuery,
  type Account,
  type Device,
  type Pairing,
  type SmsSetup,
} from '../../api';
import { financeError } from '../../errors';
import { useFinanceFormat } from '../../format';
import { usePairing, useSetupPhone } from '../../mutations';
import { RetryLine } from './RetryLine';
import { SetupSamples } from './SetupSamples';
import { SETUP_IMAGES, SETUP_STEPS, type SetupStepId } from './steps';

type StepDef = { id: 'account'; icon: 'wallet'; where: 'page' } | (typeof SETUP_STEPS)[number];
const ACCOUNT_STEP = { id: 'account', icon: 'wallet', where: 'page' } as const;
const PAIRING_SECONDS = 15 * 60;
const POLL_MS = 4000;

/**
 * «اتصال گوشی و پیامک» of one account, the one popup that is both the guide and the tool: install the
 * Shortcut, make the connection code (here, in step 3), the contact and the automation on the phone,
 * and then, in the last step, paste one deposit and one withdrawal message so the template that reads
 * them is picked or made right here. `rePair`: a phone already connected gets a fresh code (its old key
 * stops working). The state comes from the server (`smsSetupQuery`) and is polled while the popup waits
 * for the phone or for the first message.
 */
export default function SmsSetupDialog({
  account: fixed,
  choices = [],
  rePair = null,
  onClose,
}: {
  /** The account this popup is for; left out, the popup starts by asking which of `choices`. */
  account?: Account;
  choices?: Account[];
  rePair?: Device | null;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const [pickedId, setPickedId] = useState<number | null>(null);
  const account = fixed ?? choices.find((item) => item.id === pickedId) ?? null;
  // Without an account the first step asks which one.
  const steps: readonly StepDef[] = fixed ? SETUP_STEPS : [ACCOUNT_STEP, ...SETUP_STEPS];
  const [index, setIndex] = useState(rePair ? steps.findIndex((s) => s.id === 'code') : 0);
  const step = steps[index] ?? ACCOUNT_STEP;
  const last = index === steps.length - 1;
  const image = step.id === 'account' ? undefined : SETUP_IMAGES[step.id];
  const setup = useQuery({
    ...smsSetupQuery(account?.id ?? 0),
    enabled: account !== null,
    // Waiting for the phone (step 3) or for the first message (last step): ask again every few seconds.
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      if (step.id === 'code' && (!data.phone.connected || rePair)) return POLL_MS;
      if (step.id === 'samples' && data.activated_at && !data.live) return POLL_MS;
      return false;
    },
  });
  const data = setup.data;

  return (
    <Dialog
      open
      size="center"
      onClose={onClose}
      title={t('devices.setup.title')}
      subtitle={`${account ? `${m.account(account)} · ` : ''}${t('devices.guide.stepOf', {
        n: f.number(index + 1),
        total: f.number(steps.length),
      })}`}
      closeLabel={t('devices.close')}
      footer={
        <div className="flex w-full gap-2 lg:justify-between">
          <Button
            variant="quiet"
            shape="rounded"
            className="flex-1 bg-canvas lg:flex-none lg:bg-transparent"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            {t('devices.guide.back')}
          </Button>
          <Button
            shape="rounded"
            className="flex-1 lg:flex-none lg:px-7"
            disabled={account === null}
            onClick={() => (last ? onClose() : setIndex(index + 1))}
          >
            {last ? t('devices.guide.finish') : t('devices.guide.next')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <nav aria-label={t('devices.setup.progress')} className="flex gap-1.5">
          {steps.map((item, at) => (
            <button
              key={item.id}
              type="button"
              aria-label={t(`devices.setup.steps.${item.id}.title`)}
              aria-current={at === index ? 'step' : undefined}
              disabled={account === null && at > 0}
              onClick={() => setIndex(at)}
              className="group flex min-h-6 flex-1 items-center focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span
                className={`h-1 w-full rounded-full ${at <= index ? 'bg-primary' : 'bg-track'}`}
              />
            </button>
          ))}
        </nav>

        <div className="flex items-start justify-between gap-3">
          <div aria-live="polite" className="flex min-w-0 flex-col gap-1.5">
            <h3 className="m-0 font-display text-[19px] font-extrabold">
              {t(`devices.setup.steps.${step.id}.title`)}
            </h3>
            <p className="m-0 text-sm leading-7 text-text-2">
              {t(`devices.setup.steps.${step.id}.body`)}
            </p>
          </div>
          <Chip tone={step.where === 'phone' ? 'neutral' : 'info'} small>
            {t(`devices.setup.where.${step.where}`)}
          </Chip>
        </div>

        {step.id === 'account' && (
          <AccountStep choices={choices} picked={account?.id ?? null} onPick={setPickedId} />
        )}
        {step.id !== 'account' && step.id !== 'samples' && step.id !== 'code' && (
          <Picture step={step.id} image={image} icon={step.icon} n={f.number(index + 1)} />
        )}
        {step.id === 'install' && <Download />}
        {step.id === 'code' && account && (
          <CodeStep
            key={account.id}
            account={account}
            rePair={rePair}
            setup={data ?? null}
            image={image}
          />
        )}
        {step.id === 'samples' &&
          account &&
          (data ? (
            <SetupSamples key={account.id} setup={data} account={account} />
          ) : setup.isError ? (
            <RetryLine
              message={t(financeError(setup.error))}
              onRetry={() => void setup.refetch()}
            />
          ) : (
            <p className="m-0 text-sm text-text-2">{t('devices.setup.loading')}</p>
          ))}
      </div>
    </Dialog>
  );
}

/** The step's picture, or until its file is added a phone frame with the step's icon and number. */
function Picture({
  step,
  image,
  icon,
  n,
}: {
  step: Exclude<SetupStepId, 'samples'>;
  image: string | undefined;
  icon: (typeof SETUP_STEPS)[number]['icon'];
  n: string;
}) {
  const { t } = useTranslation('finance');
  return (
    <figure className="m-0 flex h-[236px] items-center justify-center overflow-hidden rounded-[22px] bg-tint lg:h-[260px]">
      {image ? (
        <img
          src={image}
          alt={t(`devices.setup.steps.${step}.alt`)}
          className="h-full w-full object-contain"
        />
      ) : (
        <div
          aria-hidden="true"
          className="relative flex h-[200px] w-[104px] flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-dashed border-primary/35 bg-surface"
        >
          <span className="absolute top-2.5 h-1.5 w-10 rounded-full bg-track" />
          <span className="flex size-12 items-center justify-center rounded-2xl bg-tint text-primary-text">
            <Icon name={icon} size={24} />
          </span>
          <span className="font-display text-[34px] leading-none font-extrabold text-primary/25">
            {n}
          </span>
        </div>
      )}
    </figure>
  );
}

/** «دانلود فایل scorize-sms.shortcut»: the signed file, or why it isn't there yet. */
function Download() {
  const { t } = useTranslation('finance');
  const ready = useQuery(shortcutReadyQuery);
  if (ready.data === false)
    return (
      <p className="m-0 flex items-start gap-2.5 rounded-2xl bg-warn-tint px-4 py-3 text-[13px] leading-6 text-warn">
        <Icon name="info" size={18} className="mt-0.5 flex-none" />
        {t('devices.setup.notReady')}
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-hair px-3.5 py-3">
      <a
        href={shortcutHref}
        download="scorize-sms.shortcut"
        aria-disabled={ready.isPending || undefined}
        dir="ltr"
        className={buttonClass('primary', 'font-extrabold', 'md', 'rounded')}
      >
        <Icon name="download" size={18} />
        {t('devices.setup.download')}
      </a>
      <span className="min-w-0 flex-[1_1_180px] text-[12px] leading-6 text-text-2">
        {t('devices.setup.downloadHint')}
      </span>
    </div>
  );
}

/** Seconds left until `until`, ticking each second; 0 once it passed. */
function useSecondsLeft(until: string) {
  const left = () => Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    if (left() === 0) return;
    const timer = window.setInterval(() => {
      const next = left();
      setSeconds(next);
      if (next === 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` reads only `until`
  }, [until]);
  return seconds;
}

/**
 * Step 3: the code of this popup's account, made when the step opens (a phone not connected yet, or a
 * re-pair), the code and its copy button side by side and centred, and «✅ وصل شد» the moment the
 * phone has traded it. A connected phone shows its name instead, with «کد تازه» and the phones that
 * could read this account too («همین گوشی»).
 */
function CodeStep({
  account,
  rePair,
  setup,
  image,
}: {
  account: Account;
  rePair: Device | null;
  setup: SmsSetup | null;
  image: string | undefined;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const pairing = usePairing();
  const usePhone = useSetupPhone(account.id);
  const [code, setCode] = useState<Pairing | null>(null);
  // The code is made once per ask, never on every poll.
  const asked = useRef(false);
  const [startedBare, setStartedBare] = useState(false);
  const [again, setAgain] = useState(false);
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const connected = setup?.phone.connected ?? false;
  const deviceId = rePair?.id ?? (again ? setup?.phone.device?.id : undefined);
  const wanted = setup !== null && (rePair !== null || again || !connected);
  const make = () => {
    asked.current = true;
    pairing.mutate(
      deviceId === undefined
        ? { wallets: [account.id], setup: account.id }
        : { device: deviceId, setup: account.id },
      {
        onSuccess: (made) => {
          setStartedBare(!connected);
          setCode(made);
        },
        onError: failed,
      },
    );
  };
  useEffect(() => {
    if (wanted && !asked.current) make();
    // Once when the step first needs a code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  // A new phone that traded the code: the polled state now says it is connected.
  const paired = code !== null && startedBare && connected;

  return (
    <div className="flex flex-col gap-3">
      {wanted && (
        <section
          aria-label={t('devices.setup.steps.code.title')}
          className="flex flex-col items-center gap-2.5 rounded-[22px] border-2 border-dashed border-primary/35 px-4 py-5 text-center"
        >
          {code ? (
            <CodeBox code={code} onNew={make} busy={pairing.isPending} />
          ) : pairing.isError ? (
            <RetryLine
              message={t(financeError(pairing.error))}
              onRetry={make}
              busy={pairing.isPending}
            />
          ) : (
            <span className="text-sm text-text-2">{t('devices.setup.making')}</span>
          )}
        </section>
      )}

      {connected && setup?.phone.device && !paired && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-good-tint px-4 py-3 text-good">
          <Icon name="check" size={18} className="flex-none" />
          <span className="min-w-0 flex-1 text-sm leading-6 font-semibold">
            {t('devices.setup.connectedTo', { name: setup.phone.device.name })}
          </span>
          {!wanted && (
            <Button variant="outline" onClick={() => setAgain(true)}>
              {t('devices.setup.newCode')}
            </Button>
          )}
        </div>
      )}
      {paired && <Notice tone="success">{t('devices.setup.justConnected')}</Notice>}

      {setup && setup.phone.reusable.length > 0 && !wanted && (
        <div className="flex flex-col gap-2 rounded-2xl bg-canvas p-3.5">
          <span className="text-[13px] leading-6 text-text-2">{t('devices.setup.reuseHint')}</span>
          <div className="flex flex-wrap gap-2">
            {setup.phone.reusable.map((phone) => (
              <Button
                key={phone.id}
                variant="outline"
                disabled={usePhone.isPending}
                onClick={() =>
                  usePhone.mutate(phone.id, {
                    onSuccess: () => toast.success(t('devices.setup.reused', { name: phone.name })),
                    onError: failed,
                  })
                }
              >
                {t('devices.setup.reuse', { name: phone.name })}
              </Button>
            ))}
          </div>
        </div>
      )}

      {image ? <Picture step="code" image={image} icon="grid" n={f.number(3)} /> : null}
    </div>
  );
}

/** The code and its copy button side by side and centred, with the minutes left. */
function CodeBox({ code, onNew, busy }: { code: Pairing; onNew: () => void; busy: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const left = useSecondsLeft(code.expires_at);
  const expired = left === 0;
  const clock = `${f.digits(String(Math.floor(left / 60)))}:${f.digits(String(left % 60).padStart(2, '0'))}`;
  return (
    <>
      <span
        aria-live={expired ? 'polite' : 'off'}
        className={`text-[12px] ${expired ? 'text-warn' : 'text-text-2'}`}
      >
        {expired ? t('devices.codeExpired') : t('devices.setup.codeClock', { clock })}
      </span>
      <div className="flex items-center justify-center gap-3">
        <output
          dir="ltr"
          aria-label={t('devices.code')}
          className={`font-display text-[34px] leading-none font-extrabold tracking-[0.18em] tabular-nums ${
            expired ? 'text-text-3 line-through' : ''
          }`}
        >
          {code.code.slice(0, 4)} {code.code.slice(4)}
        </output>
        {!expired && <CopyButton text={code.code} label={t('devices.copyCode')} />}
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-track" aria-hidden="true">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${String(Math.min(100, (left / PAIRING_SECONDS) * 100))}%` }}
        />
      </div>
      {expired && (
        <Button variant="outline" disabled={busy} onClick={onNew}>
          {t('devices.setup.newCode')}
        </Button>
      )}
    </>
  );
}

/** The first step when the popup isn't tied to an account: which account's SMS this phone reads. */
function AccountStep({
  choices,
  picked,
  onPick,
}: {
  choices: Account[];
  picked: number | null;
  onPick: (id: number) => void;
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  return (
    <ul
      role="radiogroup"
      aria-label={t('devices.setup.steps.account.title')}
      className="m-0 flex list-none flex-col gap-2 p-0"
    >
      {choices.map((item) => (
        <li key={item.id}>
          <label
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 ${
              picked === item.id
                ? 'bg-tint shadow-[inset_0_0_0_2px_var(--primary)]'
                : 'shadow-[inset_0_0_0_1px_var(--line-2)]'
            }`}
          >
            <input
              type="radio"
              name="setup-account"
              checked={picked === item.id}
              onChange={() => onPick(item.id)}
            />
            <span className="min-w-0 flex-1 font-semibold">{m.account(item)}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}
