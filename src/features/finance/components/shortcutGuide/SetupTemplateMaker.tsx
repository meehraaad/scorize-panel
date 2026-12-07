import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChoiceGroup } from '@/components/ui/Choices';
import { TextField } from '@/components/ui/TextField';
import { Notice } from '@/components/ui/Notice';
import { toast } from '@/lib/toast';
import type { Account, SetupCheck, SetupDirection, SmsSetup, SmsToken, SmsUnit } from '../../api';
import { financeError } from '../../errors';
import { useSetupActivate, useSetupCheck, useSetupTokenise } from '../../mutations';
import {
  buildParts,
  coveredBy,
  guessOther,
  isDirection,
  missingRoles,
  rolesFor,
  splitLines,
  templateProblem,
  type Role,
} from '../../smsParts';
import { TokenGrid } from '../TemplateBuilder';
import { RetryLine } from './RetryLine';

const UNITS: readonly SmsUnit[] = ['rial', 'toman'];
const DIRECTIONS: readonly SetupDirection[] = ['in', 'out'];

/**
 * «ساخت قالب» inside the setup popup: the deposit message split into tokens to tap (amount, card,
 * the bank's word for a deposit), the withdrawal's word beside it, and a live check of what the parts
 * read of BOTH pasted messages. The template is activated for this account only when both are read
 * (the server checks again).
 */
export function SetupTemplateMaker({ setup, account }: { setup: SmsSetup; account: Account }) {
  const { t } = useTranslation('finance');
  const tokenise = useSetupTokenise(account.id);
  const check = useSetupCheck(account.id);
  const activate = useSetupActivate(account.id);
  const [tokens, setTokens] = useState<SmsToken[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [other, setOther] = useState('');
  const [current, setCurrent] = useState<number | null>(null);
  const [unit, setUnit] = useState<SmsUnit>('rial');
  const [name, setName] = useState(account.title);
  // The answer of the check, with the exact input it read: any change makes it old at once.
  const [checked, setChecked] = useState<{ key: string; answer: SetupCheck | null } | null>(null);
  const run = useRef(0);
  const failed = (error: unknown) => toast.error(t(financeError(error)));

  // The deposit sample's tokens, once for these two saved messages.
  const text = setup.samples.in;
  const loadTokens = () =>
    tokenise.mutate('in', {
      onSuccess: ({ tokens: found }) => {
        setTokens(found);
        setRoles(found.map(() => 'fixed'));
        setOther('');
        setCurrent(found.findIndex((token) => token.kind === 'num'));
        setChecked(null);
      },
      onError: failed,
    });
  useEffect(() => {
    loadTokens();
    // Again only when the saved deposit text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const parts = useMemo(
    () => (tokens ? buildParts(tokens, roles, other) : []),
    [tokens, roles, other],
  );
  const missing = useMemo(() => (tokens ? missingRoles(roles) : []), [tokens, roles]);
  const problem = useMemo(
    () => (tokens ? templateProblem(tokens, roles, other) : null),
    [tokens, roles, other],
  );
  const ready = tokens !== null && missing.length === 0 && !problem;
  const covered = useMemo(() => (tokens ? coveredBy(tokens, roles) : []), [tokens, roles]);
  const lines = useMemo(() => (tokens ? splitLines(tokens) : []), [tokens]);
  const token = current !== null && current >= 0 ? tokens?.[current] : undefined;

  // What the parts read of both messages, a moment after the last change. Nothing is stored.
  // The key also holds both saved messages, so a changed sample is read again.
  const key = JSON.stringify([parts, unit, setup.samples.in, setup.samples.out]);
  const runCheck = () => {
    const id = ++run.current;
    check.mutate(
      { parts, unit },
      {
        onSuccess: (answer) => id === run.current && setChecked({ key, answer }),
        onError: () => id === run.current && setChecked({ key, answer: null }),
      },
    );
  };
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(runCheck, 400);
    return () => {
      window.clearTimeout(timer);
      // A late answer for the old input is ignored.
      run.current += 1;
    };
    // `key` stands for its parts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  const latest = checked?.key === key ? checked : null;
  const result = latest?.answer ?? null;
  const checkFailed = latest !== null && latest.answer === null;
  const reads = ready && result !== null && result.fits.in && result.fits.out;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="m-0 text-sm leading-7 font-semibold">{t('devices.setup.maker.title')}</p>
        <p className="m-0 text-[13px] leading-6 text-text-2">{t('devices.setup.maker.hint')}</p>
      </div>
      {!tokens && tokenise.isError && (
        <RetryLine
          message={t(financeError(tokenise.error))}
          onRetry={loadTokens}
          busy={tokenise.isPending}
        />
      )}
      {tokens && (
        <>
          <TokenGrid
            lines={lines}
            covered={covered}
            roles={roles}
            current={current}
            disabled={false}
            onPick={setCurrent}
          />
          {token && current !== null && (
            <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-4">
              <ChoiceGroup
                legend={t('templates.isWhat', { text: token.text })}
                look="pills"
                value={roles[current] ?? 'fixed'}
                onChange={(role) => {
                  if (isDirection(role)) {
                    const guess = guessOther(token.text);
                    if (guess) setOther(guess);
                  }
                  setRoles((all) => all.map((value, index) => (index === current ? role : value)));
                }}
                options={rolesFor(token).map((role) => ({
                  value: role,
                  label: t(`templates.roles.${role}`),
                }))}
              />
              <p className="m-0 text-sm leading-7 text-text-2">
                {t(`templates.roleHint.${roles[current] ?? 'fixed'}`)}
              </p>
              {isDirection(roles[current]) && (
                <TextField
                  label={t(
                    roles[current] === 'keyword_in'
                      ? 'templates.otherWord.out'
                      : 'templates.otherWord.in',
                  )}
                  hint={t('templates.otherWordHint')}
                  dir="auto"
                  maxLength={64}
                  value={other}
                  onChange={(event) => setOther(event.target.value)}
                />
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={t('templates.name')}
              maxLength={64}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <ChoiceGroup
              legend={t('templates.unit')}
              look="duo"
              value={unit}
              onChange={setUnit}
              options={UNITS.map((value) => ({ value, label: t(`templates.units.${value}`) }))}
            />
          </div>

          {missing.length > 0 ? (
            <Notice tone="warn">
              {t('templates.missing', {
                list: missing.map((role) => t(`templates.roles.${role}`)).join('، '),
              })}
            </Notice>
          ) : problem ? (
            <Notice tone="warn">{t(`templates.problem.${problem}`)}</Notice>
          ) : checkFailed ? (
            <RetryLine
              message={t('devices.setup.maker.checkFailed')}
              onRetry={runCheck}
              busy={check.isPending}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2" role="status">
              {DIRECTIONS.map((direction) => (
                <Chip
                  key={direction}
                  tone={result === null ? 'neutral' : result.fits[direction] ? 'good' : 'warn'}
                  small
                >
                  {t(`devices.setup.maker.${direction}`, {
                    state: t(
                      result === null
                        ? 'devices.setup.maker.trying'
                        : result.fits[direction]
                          ? 'devices.setup.maker.reads'
                          : 'devices.setup.maker.noRead',
                    ),
                  })}
                </Chip>
              ))}
            </div>
          )}

          <Button
            shape="rounded"
            className="self-start"
            disabled={!reads || !name.trim() || activate.isPending}
            onClick={() =>
              activate.mutate(
                { version: setup.version, parts, unit, name: name.trim() },
                {
                  onSuccess: () => toast.success(t('devices.setup.samples.activated')),
                  onError: failed,
                },
              )
            }
          >
            {t('devices.setup.maker.save')}
          </Button>
        </>
      )}
    </div>
  );
}
