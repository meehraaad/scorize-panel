import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import type { StaffFile, StaffState } from '../api';
import {
  dayOf,
  daysToBirthday,
  daysUntil,
  isPhoneName,
  monthsBetween,
  waitsForForm,
} from '../format';

/** A contract ending this soon (or a birthday this close) is worth a look on the file. */
const SOON_DAYS = 30;
const BIRTHDAY_DAYS = 7;

/** The state's dot on the dark hero. */
const STATE_DOT: Record<StaffState, string> = {
  active: 'bg-hero-good',
  trial: 'bg-hero-info',
  joining: 'bg-hero-accent',
  leaving: 'bg-hero-current',
  inactive: 'bg-on-hero-3',
};

/** A contact on the hero: a pill on the dark plum. */
const PILL =
  'flex min-h-9 items-center gap-2 rounded-full bg-hero-raised px-3.5 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--hero-line)]';

type Action = 'info' | 'contract' | 'salary' | 'document' | 'form' | 'moves';

/**
 * A staff file at a glance (canvas "پرونده‌ی کارمند", redesign): who they are and how to reach
 * them, then the four things HR asks first: how long they've been here, their contract, their pay
 * and who they report to. Dark plum, like the finance boards' heroes.
 */
export function FileHero({ file, actions }: { file: StaffFile; actions: ReactNode }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const name = isPhoneName(file.name) ? f.digits(file.name) : file.name;
  const plural = (key: 'summary.years' | 'summary.months', count: number) =>
    t(key, { count, n: f.number(count) });
  const latin = (value: string) => <bdi dir="ltr">{f.digits(value)}</bdi>;
  const { info, contract } = file;
  const months = file.entry_date ? monthsBetween(file.entry_date, file.leaving_date) : null;
  const left = contract?.end ? daysUntil(contract.end) : null;
  const contacts: { icon: IconName; label: string; value: ReactNode; href?: string }[] = [];
  if (info.phone_number)
    contacts.push({
      icon: 'phone',
      label: t('info.phone_number'),
      value: latin(info.phone_number),
      href: `tel:${info.phone_number}`,
    });
  if (info.office_extension)
    contacts.push({
      icon: 'building',
      label: t('info.office_extension'),
      value: latin(info.office_extension),
    });
  if (info.work_email)
    contacts.push({
      icon: 'mail',
      label: t('info.work_email'),
      value: latin(info.work_email),
      href: `mailto:${info.work_email}`,
    });
  if (file.personnel_code)
    contacts.push({
      icon: 'user',
      label: t('person.personnelCode'),
      value: latin(file.personnel_code),
    });

  const stats: {
    key: string;
    label: string;
    value: ReactNode;
    note?: ReactNode;
    warn?: boolean;
  }[] = [
    {
      key: 'tenure',
      label: t('summary.tenure'),
      value:
        months === null
          ? t('summary.none')
          : months < 1
            ? t('summary.newHere')
            : [
                months >= 12 && plural('summary.years', Math.floor(months / 12)),
                months % 12 > 0 && plural('summary.months', months % 12),
              ]
                .filter(Boolean)
                .join(t('summary.and')),
      note: file.entry_date && t('summary.since', { day: f.date(dayOf(file.entry_date)) }),
      warn: months === null,
    },
    {
      key: 'contract',
      label: t('summary.contract'),
      value: contract ? t(`contract.${contract.kind}`) : t('summary.noContract'),
      note: contract
        ? contract.end
          ? left !== null && left < 0
            ? t('summary.ended', { day: f.date(dayOf(contract.end)) })
            : t('summary.until', {
                day: f.date(dayOf(contract.end)),
                count: left ?? 0,
                n: f.number(left ?? 0),
              })
          : t('summary.noEnd')
        : undefined,
      warn: file.is_active && (!contract || (left !== null && left <= SOON_DAYS)),
    },
    {
      key: 'salary',
      label: t('summary.salary'),
      value:
        file.pay.salary === null
          ? t('summary.none')
          : t('toman', { amount: f.number(file.pay.salary) }),
      note: t(file.pay.has_insurance ? 'summary.insured' : 'summary.notInsured'),
      warn: file.is_active && file.pay.salary === null,
    },
    {
      key: 'manager',
      label: t('summary.manager'),
      value: file.manager?.name ?? t('summary.none'),
      note: file.team ? t(`team.${file.team}`) : undefined,
    },
  ];

  return (
    <section
      aria-label={t('summary.label')}
      className="flex flex-col gap-6 rounded-[28px] bg-money-hero p-5 text-on-hero shadow-hero lg:gap-8 lg:px-9 lg:py-8"
    >
      <div className="flex flex-wrap items-start gap-4 lg:gap-5">
        <Avatar name={file.name} face={file.face} size="xl" tone="onHero" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center gap-2 text-[13px] text-on-hero-2">
            <span aria-hidden="true" className={`size-2 rounded-full ${STATE_DOT[file.state]}`} />
            {t(`state.${file.state}`)}
            {waitsForForm(file.name, file.onboarding) && (
              <>
                <span aria-hidden="true" className="text-on-hero-3">
                  ·
                </span>
                <span className="text-on-hero-3">{t('onboarding.pending')}</span>
              </>
            )}
          </span>
          <h1 className="m-0 text-[26px] leading-tight font-extrabold [overflow-wrap:anywhere] lg:text-[34px]">
            {name}
          </h1>
          {file.position && <p className="m-0 text-[15px] text-on-hero-2">{file.position.name}</p>}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div>
      </div>

      {contacts.length > 0 && (
        <ul aria-label={t('summary.contact')} className="m-0 flex list-none flex-wrap gap-2 p-0">
          {contacts.map((item) => {
            const inner = (
              <>
                <Icon name={item.icon} size={15} className="text-on-hero-2" />
                <span className="sr-only">{item.label}: </span>
                {item.value}
              </>
            );
            return (
              <li key={item.label}>
                {item.href ? (
                  <a href={item.href} className={`${PILL} hover:bg-white/10`}>
                    {inner}
                  </a>
                ) : (
                  <span className={PILL}>{inner}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <dl className="m-0 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="flex flex-col gap-1 rounded-[18px] bg-hero-raised px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--hero-line)] lg:px-5 lg:py-4"
          >
            <dt className="text-[13px] text-on-hero-2">{stat.label}</dt>
            <dd className="m-0 flex flex-col gap-0.5">
              <span
                className={`text-[17px] leading-7 font-bold lg:text-[20px] ${stat.warn ? 'text-hero-current' : ''}`}
              >
                {stat.value}
              </span>
              {stat.note && <span className="text-[13px] text-on-hero-2">{stat.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface Alert {
  key: string;
  tone: 'danger' | 'warn' | 'info' | 'good';
  icon: IconName;
  text: string;
  /** A joining or leaving checklist's progress, 0–100. */
  progress?: number;
  action?: { label: string; to: Action };
}

const TONE: Record<Alert['tone'], string> = {
  danger: 'bg-danger-tint text-danger',
  warn: 'bg-warn-tint text-warn',
  info: 'bg-info-tint text-info',
  good: 'bg-good-tint text-good',
};

/** What on the file needs HR now, most urgent first; empty when nothing does. */
function useFileAlerts(file: StaffFile): Alert[] {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const alerts: Alert[] = [];
  const form = file.onboarding;
  if (ON_SERVER.hrOnboarding && form?.status === 'submitted')
    alerts.push({
      key: 'form',
      tone: 'info',
      icon: 'document',
      text: t('summary.alert.formToReview'),
      action: { label: t('summary.alert.review'), to: 'form' },
    });
  for (const move of file.moves.filter((row) => row.status === 'open'))
    alerts.push({
      key: `move-${String(move.id)}`,
      tone: move.kind === 'exit' ? 'warn' : 'info',
      icon: move.kind === 'exit' ? 'logout' : 'userPlus',
      text: t(`summary.alert.${move.kind}`, {
        done: f.number(move.done),
        total: f.number(move.total),
        day: f.date(dayOf(move.day)),
      }),
      progress: move.total > 0 ? (move.done / move.total) * 100 : 0,
      action: { label: t('summary.alert.checklist'), to: 'moves' },
    });
  if (!file.is_active) return alerts;
  const contract = file.contract;
  const left = contract?.end ? daysUntil(contract.end) : null;
  if (!contract)
    alerts.push({
      key: 'contract',
      tone: 'warn',
      icon: 'document',
      text: t('summary.alert.noContract'),
      action: { label: t('person.addContract'), to: 'contract' },
    });
  else if (left !== null && left < 0)
    alerts.push({
      key: 'contract',
      tone: 'danger',
      icon: 'document',
      text: t('summary.alert.contractEnded', { count: -left, n: f.number(-left) }),
      action: { label: t('person.addContract'), to: 'contract' },
    });
  else if (left !== null && left <= SOON_DAYS)
    alerts.push({
      key: 'contract',
      tone: 'warn',
      icon: 'clock',
      text: t(
        contract.kind === 'trial' ? 'summary.alert.trialEnding' : 'summary.alert.contractEnding',
        {
          count: left,
          n: f.number(left),
        },
      ),
      action: { label: t('person.addContract'), to: 'contract' },
    });
  if (file.pay.salary === null)
    alerts.push({
      key: 'salary',
      tone: 'warn',
      icon: 'cash',
      text: t('summary.alert.noSalary'),
      action: { label: t('person.changeSalary'), to: 'salary' },
    });
  if (file.devices.length === 0)
    alerts.push({ key: 'device', tone: 'warn', icon: 'tablet', text: t('staff.noDevice') });
  const missing = [
    file.info.national_code,
    file.info.birth_date,
    file.info.phone_number,
    file.info.address,
  ].filter((value) => !value).length;
  if (missing > 0)
    alerts.push({
      key: 'info',
      tone: 'info',
      icon: 'pen',
      text: t('summary.alert.missingInfo', { count: missing, n: f.number(missing) }),
      action: { label: t('person.edit'), to: 'info' },
    });
  if (file.documents.length === 0)
    alerts.push({
      key: 'documents',
      tone: 'info',
      icon: 'upload',
      text: t('person.noDocuments'),
      action: { label: t('person.addDocument'), to: 'document' },
    });
  const birthday = file.birth_date ? daysToBirthday(file.birth_date) : null;
  if (birthday !== null && birthday <= BIRTHDAY_DAYS)
    alerts.push({
      key: 'birthday',
      tone: 'good',
      icon: 'star',
      text:
        birthday === 0
          ? t('summary.alert.birthdayToday')
          : t('summary.alert.birthday', { count: birthday, n: f.number(birthday) }),
    });
  return alerts;
}

/**
 * «نیاز به توجه»: each thing the file is missing or that comes up soon, with the one button that
 * fixes it. A short «همه چیز مرتب است» when nothing does.
 */
export function FileAlerts({
  file,
  onAction,
}: {
  file: StaffFile;
  onAction: (to: Action) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const alerts = useFileAlerts(file);
  if (alerts.length === 0)
    return file.is_active ? (
      <p className="m-0 flex items-center gap-2.5 rounded-card-sm bg-good-tint px-5 py-3.5 text-[15px] font-medium text-good">
        <Icon name="check" size={18} />
        {t('summary.allGood')}
      </p>
    ) : null;
  return (
    <section
      aria-label={t('summary.attention')}
      className="overflow-hidden rounded-card-sm bg-surface shadow-panel lg:rounded-card"
    >
      <h2 className="m-0 flex items-center gap-2 px-5 pt-4 pb-1 text-[15px] font-bold lg:px-7">
        {t('summary.attention')}
        <span className="rounded-full bg-canvas px-2 text-[13px] font-semibold text-text-2">
          {f.number(alerts.length)}
        </span>
      </h2>
      <ul className="m-0 grid list-none p-0 pb-2 lg:grid-cols-2">
        {alerts.map((alert) => (
          <li
            key={alert.key}
            className="flex min-h-14 items-center gap-3 border-t border-hair px-5 py-2.5 lg:px-7 lg:even:border-s"
          >
            <span
              aria-hidden="true"
              className={`flex size-9 flex-none items-center justify-center rounded-xl ${TONE[alert.tone]}`}
            >
              <Icon name={alert.icon} size={17} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[15px] leading-6">{alert.text}</span>
              {alert.progress !== undefined && (
                <ProgressBar value={alert.progress} size="sm" className="max-w-56" />
              )}
            </span>
            {alert.action && (
              <button
                type="button"
                className="min-h-11 flex-none rounded-full px-3 text-[14px] font-semibold text-primary-text hover:bg-tint"
                onClick={() => {
                  if (alert.action) onAction(alert.action.to);
                }}
              >
                {alert.action.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
