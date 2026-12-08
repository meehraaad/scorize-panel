import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Chip } from '@/components/ui/Chip';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Face } from '@/lib/face/api';
import type { ContractKind, StaffFile } from '../api';
import type { OverviewWork, StaffOverview } from '../profileApi';
import {
  STATE_TONE,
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

/** A contact under the name: a small white pill. */
const PILL =
  'flex min-h-9 items-center gap-2 rounded-full bg-surface px-3.5 text-label font-medium shadow-panel';

type Action = 'info' | 'contract' | 'salary' | 'document' | 'form' | 'moves' | 'device';

interface Contact {
  icon: IconName;
  label: string;
  value: ReactNode;
  href?: string;
}

interface HeroStat {
  key: string;
  label: string;
  value: ReactNode;
  /** A short word after a number, smaller («باز», «روز مانده», «میلیون تومان»). */
  unit?: string | undefined;
  /** A share 0–1 drawn as a small ring before the value (the month's score). */
  ring?: number | null;
  note?: ReactNode;
  /** Needs work: the note in gold. */
  warn?: boolean;
  /** Better than before: the note in green. */
  good?: boolean;
}

const RING = 2 * Math.PI * 19;

/** The month's score as a small plum ring beside its number (canvas «پرونده‌ی همکار»). */
function ScoreRing({ share }: { share: number }) {
  const arc = Math.min(Math.max(share, 0), 1) * RING;
  return (
    <svg aria-hidden="true" width="46" height="46" viewBox="0 0 46 46" className="flex-none">
      <circle cx="23" cy="23" r="19" fill="none" stroke="var(--track)" strokeWidth="6" />
      {arc > 0 && (
        <circle
          cx="23"
          cy="23"
          r="19"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${String(arc)} ${String(RING)}`}
          transform="rotate(-90 23 23)"
        />
      )}
    </svg>
  );
}

/** The facts both heroes share: how long here, and the contract with the days it has left. */
function useCommonStats() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const plural = (key: 'summary.years' | 'summary.months', count: number) =>
    t(key, { count, n: f.number(count) });
  const tenure = (entry: string | null, leaving: string | null = null): HeroStat => {
    const months = entry ? monthsBetween(entry, leaving) : null;
    return {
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
      note: entry && t('summary.since', { day: f.date(dayOf(entry)) }),
      warn: months === null,
    };
  };
  const contract = (
    current: { kind: ContractKind; end: string | null } | null,
    active: boolean,
  ): HeroStat => {
    const left = current?.end ? daysUntil(current.end) : null;
    return {
      key: 'contract',
      label: t('summary.contract'),
      value: current ? t(`contract.${current.kind}`) : t('summary.noContract'),
      note: current
        ? current.end
          ? left !== null && left < 0
            ? t('summary.ended', { day: f.date(dayOf(current.end)) })
            : t('summary.until', {
                day: f.date(dayOf(current.end)),
                count: left ?? 0,
                n: f.number(left ?? 0),
              })
          : t('summary.noEnd')
        : undefined,
      warn: active && (!current || (left !== null && left <= SOON_DAYS)),
    };
  };
  return { tenure, contract };
}

/**
 * A person at a glance, in the light Apple-like header: face, name, a status
 * line and position, contact pills, and up to four facts as tiles.
 */
function PersonHero({
  label,
  name,
  face,
  status,
  position,
  contacts,
  quick,
  stats,
  actions,
  nameAs: Name = 'h1',
}: {
  /** `h2` under a page's own heading (/me's). */
  nameAs?: 'h1' | 'h2';
  label: string;
  name: string;
  face: Face | null;
  status?: ReactNode;
  position: string | null;
  contacts: Contact[];
  /** In place of the contact pills: the quick actions (HR's file). */
  quick?: ReactNode;
  stats: HeroStat[];
  actions?: ReactNode;
}) {
  const { t } = useTranslation('hr');
  return (
    <section aria-label={label} className="flex flex-col gap-6 lg:gap-7">
      <div className="flex flex-wrap items-center gap-4 lg:gap-6">
        <Avatar name={name} face={face} size="2xl" tone="brand" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Name className="m-0 text-title leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere] lg:text-[34px]">
            {name}
          </Name>
          {position && <p className="m-0 text-body text-text-2">{position}</p>}
          {status && <div className="flex flex-wrap items-center gap-2 pt-1">{status}</div>}
        </div>
        {actions && (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>
        )}
      </div>

      {quick}
      {!quick && contacts.length > 0 && (
        <ul aria-label={t('summary.contact')} className="m-0 flex list-none flex-wrap gap-2 p-0">
          {contacts.map((item) => {
            const inner = (
              <>
                <Icon name={item.icon} size={15} className="text-text-2" />
                <span className="sr-only">{item.label}: </span>
                {item.value}
              </>
            );
            return (
              <li key={item.label}>
                {item.href ? (
                  <a href={item.href} className={`${PILL} hover:bg-canvas`}>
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

      <dl className="m-0 grid grid-cols-2 overflow-hidden rounded-card bg-surface shadow-panel lg:grid-cols-4">
        {stats.map((stat, index) => (
          <div
            key={stat.key}
            className={`flex flex-col gap-1 px-5 py-5 lg:px-7 lg:py-6 ${
              index % 2 === 1 ? 'border-s border-hair' : ''
            } ${index >= 2 ? 'border-t border-hair lg:border-t-0' : ''} ${
              index === 2 ? 'lg:border-s' : ''
            }`}
          >
            <dt className="text-label text-text-2">{stat.label}</dt>
            <dd className="m-0 flex flex-col gap-1.5 pt-1">
              <span className="flex items-center gap-3">
                {stat.ring !== undefined && stat.ring !== null && <ScoreRing share={stat.ring} />}
                <span className="flex items-baseline gap-1.5">
                  <span className="text-[24px] leading-tight font-extrabold tracking-tight lg:text-[30px]">
                    {stat.value}
                  </span>
                  {stat.unit && <span className="text-small text-text-2">{stat.unit}</span>}
                </span>
              </span>
              {stat.note && (
                <span
                  className={`text-label ${stat.warn ? 'font-medium text-warn' : stat.good ? 'font-medium text-good' : 'text-text-2'}`}
                >
                  {stat.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A quick action under the name: an icon over its word, a link or a button; dimmed without one. */
const QUICK =
  'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-card-sm bg-surface px-2 py-2.5 text-label font-semibold shadow-panel';

/** «تماس», «ایمیل», «پیام» (an SMS) and «کار جدید» (a task for them) on a staff file. */
function QuickActions({
  phone,
  email,
  onTask,
}: {
  phone: string | null;
  email: string;
  onTask: () => void;
}) {
  const { t } = useTranslation('hr');
  const items: { key: string; icon: IconName; label: string; href: string | null }[] = [
    { key: 'call', icon: 'phone', label: t('hero.call'), href: phone ? `tel:${phone}` : null },
    { key: 'mail', icon: 'mail', label: t('hero.mail'), href: email ? `mailto:${email}` : null },
    { key: 'sms', icon: 'chat', label: t('hero.sms'), href: phone ? `sms:${phone}` : null },
  ];
  return (
    <nav aria-label={t('hero.quick')} className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
      {items.map((item) =>
        item.href ? (
          <a
            key={item.key}
            href={item.href}
            className={`${QUICK} text-primary-text hover:bg-tint sm:min-w-32`}
          >
            <Icon name={item.icon} size={20} />
            {item.label}
          </a>
        ) : (
          <span
            key={item.key}
            aria-disabled="true"
            title={t('hero.missing')}
            className={`${QUICK} bg-transparent text-text-3 shadow-[inset_0_0_0_1px_var(--hair)] sm:min-w-32`}
          >
            <Icon name={item.icon} size={20} />
            {item.label}
          </span>
        ),
      )}
      <button
        type="button"
        onClick={onTask}
        className={`${QUICK} text-primary-text hover:bg-tint sm:min-w-32`}
      >
        <Icon name="plus" size={20} />
        {t('hero.task')}
      </button>
    </nav>
  );
}

/**
 * A staff file at a glance (canvas «پرونده‌ی همکار»): who they are, their team and manager, whether
 * they are at work today, the quick actions, then this month's score (pay's key; else how long they
 * have been here), their tasks, their contract and their pay.
 */
export function FileHero({
  file,
  overview,
  actions,
  onTask,
  onScore,
}: {
  file: StaffFile;
  overview: StaffOverview;
  actions: ReactNode;
  onTask: () => void;
  /** The score card opens the KPI tab. */
  onScore: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const common = useCommonStats();
  const { tasks, attendance, pay } = overview;
  const tenure = common.tenure(file.entry_date, file.leaving_date);
  const previous = pay?.history.at(-1);
  const delta =
    pay?.score != null &&
    previous &&
    previous.year * 12 + previous.month === pay.year * 12 + pay.month - 1
      ? Math.round(pay.score - previous.score)
      : null;
  const score: HeroStat | null = pay
    ? {
        key: 'score',
        label: t('hero.score'),
        value: (
          <button
            type="button"
            onClick={onScore}
            className="text-start hover:text-primary-text"
            aria-label={t('hero.scoreOpen')}
          >
            {pay.score === null ? '—' : f.number(Math.round(pay.score))}
          </button>
        ),
        ring: pay.score === null ? null : pay.score / 100,
        good: delta !== null && delta > 0,
        warn: delta !== null && delta < 0,
        note:
          delta !== null
            ? t('hero.delta', {
                n: `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${f.number(Math.abs(delta))}`,
              })
            : pay.score === null
              ? t('hero.noScore')
              : undefined,
      }
    : null;
  const left = file.contract?.end ? daysUntil(file.contract.end) : null;
  const contract: HeroStat =
    file.contract?.end && left !== null && left >= 0
      ? {
          key: 'contract',
          label: t('summary.contract'),
          value: f.number(left),
          unit: t('hero.daysUnit'),
          note: t('hero.contractUntil', {
            kind: t(`contract.${file.contract.kind}`),
            day: f.date(dayOf(file.contract.end)),
          }),
          warn: file.is_active && left <= SOON_DAYS,
        }
      : common.contract(file.contract, file.is_active);
  const salary = file.pay.salary;
  // «۲۵ میلیون» reads at a glance; a salary under a million keeps its digits.
  const millions = salary !== null && salary >= 1_000_000;
  const sub = [
    file.position?.name,
    file.team && t(`team.${file.team}`),
    file.manager && t('hero.manager', { name: file.manager.name }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <PersonHero
      label={t('summary.label')}
      name={isPhoneName(file.name) ? f.digits(file.name) : file.name}
      face={file.face}
      position={sub || null}
      status={
        <>
          <Chip tone={STATE_TONE[file.state]} small dot>
            {t(`state.${file.state}`)}
          </Chip>
          {attendance && file.is_active && (
            <Chip tone={attendance.present_today > 0 ? 'good' : 'neutral'} small dot>
              {t(attendance.present_today > 0 ? 'hero.atWork' : 'hero.notAtWork')}
            </Chip>
          )}
          {waitsForForm(file.name, file.onboarding) && (
            <Chip tone="neutral" small>
              {t('onboarding.pending')}
            </Chip>
          )}
        </>
      }
      contacts={[]}
      quick={
        <QuickActions phone={file.info.phone_number} email={file.info.work_email} onTask={onTask} />
      }
      actions={actions}
      stats={[
        score ?? tenure,
        {
          key: 'tasks',
          label: t('hero.tasks'),
          value: f.number(tasks.open),
          unit: t('hero.openUnit'),
          note:
            tasks.overdue > 0
              ? t('profile.glance.overdue', { count: tasks.overdue, n: f.number(tasks.overdue) })
              : t('hero.noneLate'),
          warn: tasks.overdue > 0,
        },
        contract,
        {
          key: 'salary',
          label: t('summary.salary'),
          value:
            salary === null
              ? t('summary.none')
              : f.number(millions ? Math.round(salary / 100_000) / 10 : salary),
          unit: salary === null ? undefined : t(millions ? 'hero.million' : 'hero.tomanUnit'),
          note: [
            t(file.pay.has_insurance ? 'summary.insured' : 'summary.notInsured'),
            score && typeof tenure.value === 'string' && tenure.value,
          ]
            .filter(Boolean)
            .join(' · '),
          warn: file.is_active && file.pay.salary === null,
        },
      ]}
    />
  );
}

/**
 * «من» at a glance, before any password: who I am here, how to reach me inside the company, how
 * long I've worked here, my contract, my manager and my team.
 */
export function MeHero({ work }: { work: OverviewWork }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const common = useCommonStats();
  const latin = (value: string | number) => <bdi dir="ltr">{f.digits(value)}</bdi>;
  const contacts: Contact[] = [];
  if (work.office_extension)
    contacts.push({
      icon: 'building',
      label: t('info.office_extension'),
      value: latin(work.office_extension),
    });
  if (work.mobile_extension)
    contacts.push({
      icon: 'phone',
      label: t('info.mobile_extension'),
      value: latin(work.mobile_extension),
    });
  if (work.work_email)
    contacts.push({ icon: 'mail', label: t('info.work_email'), value: latin(work.work_email) });
  if (work.personnel_code)
    contacts.push({
      icon: 'user',
      label: t('person.personnelCode'),
      value: latin(work.personnel_code),
    });
  return (
    <PersonHero
      nameAs="h2"
      label={t('summary.label')}
      name={work.name}
      face={work.face}
      position={work.position?.name ?? null}
      contacts={contacts}
      stats={[
        common.tenure(work.entry_date),
        common.contract(work.contract, true),
        {
          key: 'manager',
          label: t('summary.manager'),
          value: work.manager?.name ?? t('summary.none'),
        },
        {
          key: 'team',
          label: t('summary.team'),
          value:
            work.teams.length > 0
              ? f.list(work.teams.map((team) => t(`team.${team}`)))
              : t('summary.none'),
        },
      ]}
    />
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

/** A solid square in the alert's colour, its icon in white (canvas «نیاز به توجه»). */
const TONE: Record<Alert['tone'], string> = {
  danger: 'bg-danger text-on-primary',
  warn: 'bg-warn text-on-primary',
  info: 'bg-info text-on-primary',
  good: 'bg-good text-on-primary',
};

/** What on the file needs HR now, most urgent first; empty when nothing does. */
function useFileAlerts(file: StaffFile, canDevice: boolean): Alert[] {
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
      action: { label: t('summary.alert.renew'), to: 'contract' },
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
    alerts.push({
      key: 'device',
      tone: 'warn',
      icon: 'tablet',
      text: t('staff.noDevice'),
      ...(canDevice && { action: { label: t('summary.alert.addDevice'), to: 'device' as const } }),
    });
  const empty = (['national_code', 'birth_date', 'phone_number', 'address'] as const).filter(
    (key) => !file.info[key],
  );
  const missing = empty.length;
  if (missing > 0)
    alerts.push({
      key: 'info',
      tone: 'info',
      icon: 'pen',
      text: t('summary.alert.missingInfo', {
        count: missing,
        fields: empty.map((key) => t(`summary.alert.field.${key}`)).join(t('summary.and')),
      }),
      action: { label: t('summary.alert.complete'), to: 'info' },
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
  canDevice = false,
}: {
  file: StaffFile;
  onAction: (to: Action) => void;
  /** The viewer keeps the terminal's numbers: «روی دستگاه نیست» leads there. */
  canDevice?: boolean;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const alerts = useFileAlerts(file, canDevice);
  if (alerts.length === 0)
    return file.is_active ? (
      <p className="m-0 flex items-center gap-2.5 rounded-card-sm bg-good-tint px-5 py-3.5 text-[15px] font-medium text-good">
        <Icon name="check" size={18} />
        {t('summary.allGood')}
      </p>
    ) : null;
  return (
    <section aria-label={t('summary.attention')} className="flex flex-col gap-2.5">
      <h2 className="m-0 flex items-center gap-2 px-1 text-label font-semibold text-text-2">
        {t('summary.attention')}
        <span className="rounded-full bg-track px-2 text-[12px] font-semibold">
          {f.number(alerts.length)}
        </span>
      </h2>
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-card-sm bg-surface p-0 shadow-panel lg:rounded-card">
        {alerts.map((alert) => (
          <li
            key={alert.key}
            className="flex min-h-15 items-center gap-3.5 border-t border-hair px-5 py-3 first:border-t-0 lg:px-6"
          >
            <span
              aria-hidden="true"
              className={`flex size-8 flex-none items-center justify-center rounded-[9px] ${TONE[alert.tone]}`}
            >
              <Icon name={alert.icon} size={16} />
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
                className="flex min-h-11 flex-none items-center gap-1 rounded-full ps-3 pe-2 text-[14px] font-semibold text-primary-text hover:bg-tint"
                onClick={() => {
                  if (alert.action) onAction(alert.action.to);
                }}
              >
                {alert.action.label}
                <Icon name="chevronEnd" size={16} className="text-text-3" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
