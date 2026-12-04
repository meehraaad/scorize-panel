import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { StatGrid } from '@/components/ui/StatGrid';
import { useFormat } from '@/lib/i18n/useFormat';
import type { CustomerReport, ReportService } from './api';
import { customerDocumentsPath, customerWorkDeskPath, customerWorkspacePath } from './paths';

/** `customer`: the version for the customer (no colleagues' names, internal warnings or days at a stage). */
interface Part {
  report: CustomerReport;
  customer: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
const KIND_ICONS: Record<string, IconName> = {
  admission: 'graduation',
  visa: 'shield',
  search: 'search',
  correspondence: 'mail',
};

function daysSince(at: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / DAY));
}

/** The verdict first: what needs attention now (staff), or how far the case has come (customer). */
export function ReportHealth({ report, customer, id }: Part & { id: number }) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const { contract, work_done: done, alerts, admissions } = report;
  const attention = alerts.length > 0;
  const percent = (value: number) => t('workspace.report.percent', { value: f.number(value) });
  return (
    <Card aria-labelledby="report-health" className="grid lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-5 lg:p-7">
        <div className="flex items-center gap-3">
          <span
            className={`flex size-11 flex-none items-center justify-center rounded-2xl ${
              attention && !customer ? 'bg-warn-tint text-warn' : 'bg-good-tint text-good'
            }`}
          >
            <Icon name={attention && !customer ? 'alert' : 'check'} size={22} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="text-label text-text-2">
              {t(customer ? 'workspace.report.health.yours' : 'workspace.report.health.label')}
            </span>
            <h2
              id="report-health"
              className={`m-0 text-section font-bold ${attention && !customer ? 'text-warn' : ''}`}
            >
              {customer
                ? admissions.accepted > 0
                  ? t('workspace.report.health.accepted', { count: admissions.accepted })
                  : t('workspace.report.health.working')
                : t(
                    attention
                      ? 'workspace.report.health.attention'
                      : 'workspace.report.health.fine',
                  )}
            </h2>
          </div>
        </div>
        {customer ? (
          done !== null && (
            <p className="m-0 text-small text-text-2">
              {t('workspace.report.health.workingHint', { done: percent(done) })}
            </p>
          )
        ) : attention ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {alerts.map((alert) => {
              const action = alertAction(alert.kind);
              // No owner: choose one in the services card at the end of this page.
              const to =
                alert.kind === 'stuck'
                  ? customerWorkspacePath(id, `desk/${String(alert.service)}`)
                  : alert.kind === 'messages_waiting'
                    ? customerWorkDeskPath(id)
                    : alert.kind.startsWith('documents')
                      ? customerDocumentsPath(id)
                      : null;
              return (
                <li
                  key={`${alert.kind}:${String(alert.service)}`}
                  className="flex min-h-tap flex-wrap items-center gap-x-3 gap-y-1 text-small"
                >
                  <span aria-hidden="true" className="size-2 flex-none rounded-full bg-warn" />
                  <span className="min-w-0 flex-1">
                    {t(`workspace.report.alert.${alert.kind}`, {
                      subject: alert.subject ?? '',
                      count: alert.count ?? 0,
                    })}
                  </span>
                  {alert.kind === 'no_owner' && action && (
                    <a
                      href="#case-services"
                      className="flex min-h-tap items-center text-label font-semibold text-primary-text print:hidden"
                    >
                      {t(`workspace.report.action.${action}`)}
                    </a>
                  )}
                  {to && action && (
                    <Link
                      to={to}
                      className="flex min-h-tap items-center text-label font-semibold text-primary-text print:hidden"
                    >
                      {t(`workspace.report.action.${action}`)}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="m-0 text-small text-text-2">{t('workspace.report.health.fineHint')}</p>
        )}
      </div>
      <div className="flex flex-col justify-center gap-5 p-5 shadow-[inset_0_1px_0_var(--hair)] lg:p-7 lg:shadow-none">
        {contract.time_used !== null && (
          <Meter
            label={t('workspace.report.time')}
            value={contract.time_used}
            text={t('workspace.report.timeValue', {
              used: percent(contract.time_used),
              days: f.number(contract.days_left ?? 0),
            })}
            muted
          />
        )}
        {done !== null && (
          <Meter label={t('workspace.report.done')} value={done} text={percent(done)} />
        )}
        {done !== null && contract.time_used !== null && (
          <span
            className={`flex items-center gap-1.5 text-label ${
              done >= contract.time_used ? 'text-good' : 'text-warn'
            }`}
          >
            <Icon name={done >= contract.time_used ? 'check' : 'clock'} size={16} />
            {t(
              done >= contract.time_used ? 'workspace.report.ahead' : 'workspace.report.behindPace',
            )}
          </span>
        )}
      </div>
    </Card>
  );
}

function alertAction(kind: CustomerReport['alerts'][number]['kind']) {
  if (kind === 'no_owner' || kind === 'stuck') return kind;
  if (kind === 'documents_overdue' || kind === 'documents_review') return 'documents';
  if (kind === 'messages_waiting') return 'messages';
  return null;
}

function Meter({
  label,
  value,
  text,
  muted = false,
}: {
  label: string;
  value: number;
  text: string;
  muted?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-small">
        <span className="text-text-2">{label}</span>
        <strong className={`tabular-nums ${muted ? '' : 'text-primary-text'}`}>{text}</strong>
      </div>
      <ProgressBar value={value} label={label} tone={muted ? 'good' : 'primary'} />
    </div>
  );
}

/** Admissions, professor replies, documents and reply time. */
export function ReportNumbers({ report, customer }: Part) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const { admissions, emails, documents } = report;
  const minutes = report.median_minutes;
  const reply =
    minutes === null
      ? t('workspace.report.stats.none')
      : minutes >= 60
        ? t('workspace.report.stats.hours', { n: f.number(Math.round(minutes / 60)) })
        : t('workspace.report.stats.minutes', { n: f.number(minutes) });
  return (
    <StatGrid
      label={t('workspace.report.stats.label')}
      stats={[
        {
          label: t('workspace.report.stats.admissions'),
          value: f.number(admissions.accepted),
          unit: t('workspace.report.stats.admissionsUnit', { n: f.number(admissions.applied) }),
          note: t('workspace.report.stats.admissionsNote', { n: f.number(admissions.waiting) }),
          tone: admissions.accepted > 0 ? 'good' : 'default',
        },
        {
          label: t('workspace.report.stats.replies'),
          value: f.number(emails.answered),
          unit: t('workspace.report.stats.repliesUnit', { n: f.number(emails.sent) }),
          ...(!customer &&
            emails.failed > 0 && {
              note: t('workspace.report.stats.repliesNote', { n: f.number(emails.failed) }),
            }),
        },
        {
          label: t('workspace.report.stats.documents'),
          value: f.number(documents.ready),
          unit: t('workspace.report.stats.documentsUnit', { n: f.number(documents.required) }),
          ...(!customer && {
            note: t('workspace.report.stats.documentsNote', {
              review: f.number(documents.review),
              overdue: f.number(documents.overdue),
            }),
          }),
        },
        {
          label: t('workspace.report.stats.reply'),
          value: reply,
          note: customer
            ? t('workspace.report.stats.replyNoteCustomer')
            : t('workspace.report.stats.replyNote', { n: f.number(report.waiting) }),
          tone: !customer && report.waiting > 0 ? 'urgent' : 'default',
        },
      ]}
    />
  );
}

/** One row per service and writing order: its stage, owner, how far along and, for staff, since when. */
export function ReportServices({ report, customer }: Part) {
  const { t } = useTranslation(['executive', 'supervisor']);
  const f = useFormat();
  const rows = [
    ...report.services.map((service) => serviceRow(service)),
    ...report.writing.map((order) => ({
      key: `writing-${String(order.id)}`,
      icon: 'pen' as const,
      name: t(`supervisor:writingType.${order.kind}`, { defaultValue: order.kind }),
      owner: order.writer
        ? t('workspace.report.writer', { name: order.writer })
        : t('workspace.report.noWriter'),
      ownerMissing: !order.writer,
      stage: t(`status.${order.state}`, { defaultValue: order.state }),
      days: null,
      stuck: false,
      progress: order.progress,
      step: null,
      steps: 0,
    })),
  ];
  const finished =
    report.services.filter((service) => service.closed).length +
    report.writing.filter((order) => order.progress === 100).length;

  function serviceRow(service: ReportService) {
    const days = service.since && !service.closed ? daysSince(service.since) : null;
    return {
      key: String(service.id),
      icon: KIND_ICONS[service.kind] ?? 'folder',
      name: service.name,
      owner: service.owner ?? t('customers.unassigned'),
      ownerMissing: !service.owner && !service.closed,
      stage: service.closed
        ? (service.stage ?? t('workspace.report.finished'))
        : (service.stage ?? t('workspace.report.noStage')),
      days,
      stuck: days !== null && days > 21,
      progress: service.progress,
      step: service.step,
      steps: service.steps,
    };
  }

  return (
    <SectionCard
      id="service-progress"
      title={t('workspace.report.progress')}
      end={
        rows.length > 0 && (
          <span className="text-label text-text-2">
            {t('workspace.report.progressCount', {
              n: f.number(rows.length),
              done: f.number(finished),
            })}
          </span>
        )
      }
    >
      {rows.length === 0 ? (
        <EmptyState>{t('workspace.report.noServices')}</EmptyState>
      ) : (
        <ul className="m-0 list-none p-0">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 shadow-[inset_0_1px_0_var(--hair)] lg:flex-nowrap lg:px-8"
            >
              <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-canvas text-primary-text">
                <Icon name={row.icon} size={19} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{row.name}</span>
                <span
                  className={`text-label ${row.ownerMissing && !customer ? 'font-semibold text-warn' : 'text-text-2'}`}
                >
                  {customer ? t('workspace.report.team') : row.owner}
                </span>
              </div>
              <div className="order-last flex w-full min-w-0 flex-col gap-1.5 lg:order-none lg:w-auto lg:flex-1">
                {row.steps > 0 ? (
                  <Steps step={row.step} steps={row.steps} warn={row.stuck && !customer} />
                ) : (
                  row.progress !== null && <ProgressBar value={row.progress} size="sm" />
                )}
                <span className="flex flex-wrap gap-x-2 text-label text-text-2">
                  <span className="font-medium text-text">{row.stage}</span>
                  {!customer && row.days !== null && (
                    <span className={row.stuck ? 'font-semibold text-warn' : ''}>
                      {t('workspace.report.days', { count: row.days })}
                    </span>
                  )}
                </span>
              </div>
              <strong className="w-14 flex-none text-end tabular-nums">
                {row.progress === null
                  ? ''
                  : t('workspace.report.percent', { value: f.number(row.progress) })}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function Steps({ step, steps, warn }: { step: number | null; steps: number; warn: boolean }) {
  const { t } = useTranslation('executive');
  const current = step ?? 0;
  return (
    <div
      role="img"
      aria-label={t('workspace.report.stepsOf', { step: current, steps })}
      className="flex gap-1"
    >
      {Array.from({ length: steps }, (_, index) => (
        <span
          key={index}
          className={`h-1.5 flex-1 rounded-full ${
            index + 1 < current
              ? 'bg-primary'
              : index + 1 === current
                ? warn
                  ? 'bg-warn'
                  : 'bg-primary/35'
                : 'bg-track'
          }`}
        />
      ))}
    </div>
  );
}

/** Suggested, applied and admitted in each country, as one bar each. */
export function ReportCountries({ report }: Part) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const { countries } = report.admissions;
  return (
    <SectionCard id="report-countries" title={t('workspace.report.countries')} variant="panel">
      {countries.length === 0 ? (
        <EmptyState>{t('workspace.report.noCountries')}</EmptyState>
      ) : (
        <>
          <div aria-hidden="true" className="flex flex-wrap gap-4 text-label text-text-2">
            <Legend className="bg-tint">{t('workspace.report.legend.suggested')}</Legend>
            <Legend className="bg-primary/35">{t('workspace.report.legend.applied')}</Legend>
            <Legend className="bg-primary">{t('workspace.report.legend.accepted')}</Legend>
          </div>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {countries.map((row) => {
              const of = (n: number) => `${String(row.suggested ? (100 * n) / row.suggested : 0)}%`;
              return (
                <li key={row.country} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-small">
                    <strong className="font-semibold">{row.country}</strong>
                    <span className="text-label text-text-2">
                      {t('workspace.report.countryLine', {
                        suggested: f.number(row.suggested),
                        applied: f.number(row.applied),
                        accepted: f.number(row.accepted),
                      })}
                    </span>
                  </div>
                  <div aria-hidden="true" className="relative h-3 rounded-full bg-tint">
                    <span
                      className="absolute inset-y-0 start-0 rounded-full bg-primary/35"
                      style={{ width: of(row.applied) }}
                    />
                    <span
                      className="absolute inset-y-0 start-0 rounded-full bg-primary"
                      style={{ width: of(row.accepted) }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionCard>
  );
}

function Legend({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-sm ${className}`} />
      {children}
    </span>
  );
}

/** The customer's messages and the email bot's emails to professors. */
export function ReportContact({ report, customer }: Part) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const { emails } = report;
  return (
    <SectionCard id="report-contact" title={t('workspace.report.contact')} variant="panel">
      {!customer && (
        <div className="flex flex-col gap-2">
          <span className="text-label text-text-2">{t('workspace.report.messages')}</span>
          <dl className="m-0 grid grid-cols-3 gap-2">
            <Tile tone="bg-good-tint text-good" label={t('workspace.report.answered')}>
              {f.number(report.answered)}
            </Tile>
            <Tile tone="bg-canvas" label={t('workspace.report.waiting')}>
              {f.number(report.waiting)}
            </Tile>
            <Tile tone="bg-warn-tint text-warn" label={t('workspace.report.slow')}>
              {f.number(report.slow)}
            </Tile>
          </dl>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-label text-text-2">{t('workspace.report.emails')}</span>
        {emails.total === 0 ? (
          <p className="m-0 text-small text-text-2">{t('workspace.report.noEmails')}</p>
        ) : (
          <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2 text-small">
            <Figure label={t('workspace.report.sent')}>{f.number(emails.sent)}</Figure>
            <Figure label={t('workspace.report.replied')} className="text-good">
              {f.number(emails.answered)}
            </Figure>
            {!customer && (
              <Figure label={t('workspace.report.failed')} className="text-warn">
                {f.number(emails.failed)}
              </Figure>
            )}
          </dl>
        )}
      </div>
    </SectionCard>
  );
}

function Tile({ tone, label, children }: { tone: string; label: string; children: string }) {
  return (
    <div className={`flex flex-col-reverse rounded-2xl p-3 ${tone}`}>
      <dt className="text-caption">{label}</dt>
      <dd className="m-0 text-section font-bold tabular-nums">{children}</dd>
    </div>
  );
}

function Figure({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: string;
}) {
  return (
    <div className="flex flex-row-reverse items-baseline gap-1.5">
      <dt className="text-text-2">{label}</dt>
      <dd className={`m-0 text-section font-bold tabular-nums ${className}`}>{children}</dd>
    </div>
  );
}

const GROUPS = ['all', 'admission', 'documents', 'writing', 'services'] as const;
const DOT: Record<string, string> = {
  accepted: 'bg-good',
  document_returned: 'bg-warn',
  rejected: 'bg-text-3',
  stage: 'bg-text-3',
};

/** The case's milestones in the period, newest first, by kind. */
export function ReportEvents({ report, customer }: Part) {
  const { t } = useTranslation(['executive', 'supervisor']);
  const f = useFormat();
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('all');
  const events = report.events.filter(
    (event) => (group === 'all' || event.group === group) && !(customer && event.internal),
  );
  return (
    <SectionCard
      id="report-events"
      title={t('workspace.report.events')}
      end={
        <div className="print:hidden">
          <FilterTabs
            label={t('workspace.report.eventGroups')}
            look="pills"
            value={group}
            onChange={setGroup}
            options={GROUPS.map((value) => ({
              value,
              label: t(`workspace.report.group.${value}`),
            }))}
          />
        </div>
      }
    >
      {events.length === 0 ? (
        <EmptyState>{t('workspace.report.noEvents')}</EmptyState>
      ) : (
        <ol className="m-0 list-none px-5 pb-4 lg:px-8 lg:pb-6">
          {events.map((event, index) => (
            <li
              key={`${event.kind}:${event.at}:${String(index)}`}
              className="flex items-start gap-3 py-2"
            >
              <time dateTime={event.at} className="w-24 flex-none pt-0.5 text-label text-text-2">
                {f.dateShort(event.at)}
              </time>
              <span
                aria-hidden="true"
                className={`mt-2 size-2.5 flex-none rounded-full ${DOT[event.kind] ?? 'bg-primary'}`}
              />
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">
                  {t(`workspace.report.event.${event.kind}`, {
                    subject:
                      event.group === 'writing'
                        ? t(`supervisor:writingType.${event.subject}`, {
                            defaultValue: event.subject,
                          })
                        : event.subject,
                    number: f.number(event.number ?? 0),
                  })}
                </span>
                {!customer && event.by && (
                  <span className="text-label text-text-2">{event.by}</span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}
