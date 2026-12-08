import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { FaceDot } from '@/components/customers/FaceDot';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { IconButton } from '@/components/ui/IconButton';
import { QuerySection } from '@/components/ui/QuerySection';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { fileQuery, isStaffFile, type StaffRow } from '../api';
import { CONTRACT_TONE, STATE_TONE, dayOf, daysUntil } from '../format';
import { personPath } from '../paths';
import {
  firstDayOf,
  type Kpi,
  type KpiResults,
  type PayMonth,
  type ResultRow,
  type Slip,
} from '../pay/api';
import { Disputes } from '../pay/components/Disputes';
import { MonthTab } from '../pay/components/PersonSheet';
import type { PaneTab } from '../staffParams';

const PersonGlance = lazy(() => import('../pay/components/PersonGlance'));

/**
 * One person beside the staff list (canvas "کارکنان", the side panel): who they are and the
 * month's three figures, then «همه‌چیز در یک نگاه» (everything their pay is made of), the month's
 * one-off lines and slip, and «پرونده» (role, manager, contract, salary history and the way to the
 * full file). The pay tabs need pay's key; the rest is HR's.
 */
export function PersonPane({
  row,
  month,
  tab,
  onTab,
  onClose,
  canPay,
  canManage,
  slip,
  result,
  results,
  kpis,
  paid,
  monthLoad,
  inSheet = false,
}: {
  row: StaffRow;
  month: PayMonth;
  tab: PaneTab;
  onTab: (tab: PaneTab) => void;
  onClose: () => void;
  canPay: boolean;
  canManage: boolean;
  slip: Slip | undefined;
  result: ResultRow | undefined;
  results: KpiResults | undefined;
  kpis: Map<number, Kpi>;
  paid: boolean;
  /** The month's results and payroll while they load or after they failed. */
  monthLoad?: { pending: boolean; error: unknown; retry: () => void };
  /** On a phone the pane is a bottom sheet, which has its own title and close button. */
  inSheet?: boolean;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  // Beside the list (not a sheet, which manages its own focus): focus moves into the pane when a
  // row opens it, Esc closes it, and focus goes back to the row it came from
  const paneRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (inSheet) return;
    const from = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    paneRef.current?.focus({ preventScroll: true });
    return () => {
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, [inSheet, row.id]);
  const tabs: PaneTab[] = canPay ? ['glance', 'month', 'info'] : ['info'];
  const shown = tabs.includes(tab) ? tab : 'info';
  const monthName = f.month(firstDayOf(month));
  const score = slip?.kpi_score ?? result?.score ?? null;
  const goals = result ? result.kpis.flatMap((id) => kpis.get(id) ?? []) : [];
  const disputes = (results?.disputes ?? []).filter((item) => item.staff.id === row.id);
  const sub = [row.position?.name, row.team && t('pane.teamOf', { team: t(`team.${row.team}`) })]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      ref={inSheet ? undefined : paneRef}
      tabIndex={inSheet ? undefined : -1}
      aria-label={row.name}
      onKeyDown={
        inSheet
          ? undefined
          : (event) => {
              if (event.key === 'Escape' && !event.defaultPrevented) {
                event.stopPropagation();
                onClose();
              }
            }
      }
      className="flex flex-col overflow-hidden outline-none"
    >
      <div
        className={`flex flex-col gap-4 bg-hero text-on-hero ${inSheet ? 'rounded-2xl p-4' : 'p-5'}`}
      >
        <div className="flex items-center gap-3">
          {row.face ? (
            <FaceDot name={row.name} face={row.face} />
          ) : (
            <Avatar name={row.name} size="md" />
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            {!inSheet && <h2 className="m-0 truncate text-[20px] font-extrabold">{row.name}</h2>}
            <span className="truncate text-[13px] text-on-hero-2">{sub}</span>
          </div>
          {!inSheet && (
            <IconButton icon="close" tone="inherit" aria-label={t('close')} onClick={onClose} />
          )}
        </div>
        {canPay && (
          <dl className="m-0 grid grid-cols-3 gap-2 text-[12px] text-on-hero-2">
            <Figure label={t('pane.total')}>{row.pay ? f.number(row.pay.total) : '—'}</Figure>
            <Figure label={t('pane.score', { month: monthName })}>
              {result && result.missing > 0
                ? t('pane.incomplete')
                : score === null
                  ? '—'
                  : t('me.percent', { n: f.number(Math.round(score * 10) / 10) })}
            </Figure>
            <Figure label={t('pane.net', { month: monthName })}>
              {slip ? f.number(slip.net) : '—'}
            </Figure>
          </dl>
        )}
      </div>
      <div className={`flex flex-col gap-5 ${inSheet ? 'pt-5' : 'p-5'}`}>
        {tabs.length > 1 && (
          <FilterTabs
            compact={!inSheet}
            label={t('pay.sheet.tabs')}
            value={shown}
            onChange={onTab}
            options={tabs.map((value) => ({
              value,
              label:
                value === 'month'
                  ? t('pane.tab.month', { month: monthName })
                  : t(`pane.tab.${value}`),
            }))}
          />
        )}
        {shown === 'glance' ? (
          <Suspense fallback={<SkeletonRows rows={6} />}>
            <PersonGlance staff={row.id} month={month} />
          </Suspense>
        ) : shown === 'month' ? (
          <QuerySection
            pending={monthLoad?.pending ?? false}
            error={monthLoad?.error ?? null}
            retry={monthLoad?.retry ?? (() => undefined)}
          >
            <div className="flex flex-col gap-5">
              {disputes.length > 0 && <Disputes disputes={disputes} readOnly={paid} />}
              {slip && results ? (
                <MonthTab slip={slip} row={result} goals={goals} results={results} paid={paid} />
              ) : (
                <EmptyState variant="padded">{t('pane.noSlip', { month: monthName })}</EmptyState>
              )}
            </div>
          </QuerySection>
        ) : (
          <InfoTab row={row} canManage={canManage} />
        )}
      </div>
    </section>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="truncate">{label}</dt>
      <dd className="m-0 text-[15px] font-bold break-words text-on-hero tabular-nums lg:text-[16px]">
        {children}
      </dd>
    </div>
  );
}

/** «پرونده»: role, manager, contract, state and the salary's history, then the full file. */
function InfoTab({ row, canManage }: { row: StaffRow; canManage: boolean }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  // The salary's history is on the file, which only HR's key reads in full.
  const file = useQuery({ ...fileQuery(row.id), enabled: canManage });
  const record = file.data;
  const changes = record && isStaffFile(record) ? record.pay.changes : [];
  const contract = row.contract;
  const left = contract?.end ? daysUntil(contract.end) : null;
  return (
    <div className="flex flex-col gap-5">
      <dl className="m-0 grid grid-cols-2 gap-4 text-[12px] text-text-2">
        <Fact label={t('pane.role')}>{row.position?.name ?? '—'}</Fact>
        <Fact label={t('pane.manager')}>{row.manager?.name ?? '—'}</Fact>
        <Fact label={t('pane.contract')}>
          {contract ? (
            <span className="flex flex-col gap-0.5">
              <Chip tone={CONTRACT_TONE[contract.kind]} small>
                {t(`contract.${contract.kind}`)}
              </Chip>
              <span
                className={`text-[12px] ${left !== null && left <= 30 ? 'text-warn' : 'text-text-2'}`}
              >
                {contract.end
                  ? t('pane.until', {
                      day: f.date(dayOf(contract.end)),
                      left:
                        left !== null && left >= 0 && left <= 30
                          ? t('pane.daysLeft', { n: f.number(left) })
                          : '',
                    })
                  : t('pane.noEnd')}
              </span>
            </span>
          ) : (
            '—'
          )}
        </Fact>
        <Fact label={t('pane.state')}>
          <Chip tone={STATE_TONE[row.state]} small dot>
            {t(`state.${row.state}`)}
          </Chip>
        </Fact>
      </dl>
      {canManage && (
        <section aria-label={t('pane.history')} className="flex flex-col gap-1">
          <h3 className="m-0 text-[13px] font-semibold text-text-2">{t('pane.history')}</h3>
          {file.isError ? (
            <QuerySection pending={false} error={file.error} retry={() => void file.refetch()}>
              {null}
            </QuerySection>
          ) : file.isPending ? (
            <SkeletonRows rows={2} />
          ) : changes.length === 0 ? (
            <p className="m-0 text-[14px] text-text-2">{t('pane.noHistory')}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {changes.map((change) => (
                <li
                  key={change.id}
                  className="flex items-center justify-between gap-3 border-b border-hair py-2 text-[14px]"
                >
                  <span className="min-w-0">
                    {f.date(dayOf(change.effective))}
                    {change.note && (
                      <span className="text-[12px] text-text-2"> · {change.note}</span>
                    )}
                  </span>
                  <b className="tabular-nums">{f.number(change.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <Link className="min-h-11 content-center font-bold text-primary-text" to={personPath(row.id)}>
        {t('pane.fullFile')}
      </Link>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt>{label}</dt>
      <dd className="m-0 text-[15px] font-bold text-text">{children}</dd>
    </div>
  );
}
