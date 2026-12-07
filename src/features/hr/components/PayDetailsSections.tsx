import { useTranslation } from 'react-i18next';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { dayOf } from '../format';
import type { MyMonth } from '../me/api';
import { Facts } from './Facts';

/**
 * Extra pay details added by the unified staff/payroll API (`api/hr/v1/me.py`):
 * base compensation, penalized tasks, and team-specific money (sales commission, writer rates/payout).
 */
export function PayDetailsSections({ data }: { data: MyMonth }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  const { compensation, team_money: teamMoney, penalized_tasks: penalized } = data;
  const writerRates = teamMoney ? Object.entries(teamMoney.writer_rates) : [];
  const hasTeamMoney =
    teamMoney &&
    (teamMoney.sales_commission > 0 || teamMoney.writer_payout > 0 || writerRates.length > 0);

  return (
    <>
      {compensation && (
        <SectionCard id="pay-compensation" variant="panel" size="lg" title={t('person.pay')}>
          <Facts
            label={t('person.pay')}
            rows={[
              [t('person.salary'), compensation.salary !== null ? toman(compensation.salary) : ''],
              [t('person.insurance'), t(compensation.has_insurance ? 'yes' : 'no')],
              [t('person.commission'), compensation.commission],
            ]}
          />
        </SectionCard>
      )}
      {hasTeamMoney && (
        <SectionCard
          id="pay-team-money"
          variant="panel"
          size="lg"
          title={t('profile.teamMoney.title')}
        >
          <dl className="m-0 flex flex-col">
            {teamMoney.sales_commission > 0 && (
              <div className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0">
                <dt className="text-[15px]">{t('profile.teamMoney.salesCommission')}</dt>
                <dd className="m-0 text-[15px] font-semibold" dir="ltr">
                  {toman(teamMoney.sales_commission)}
                </dd>
              </div>
            )}
            {teamMoney.writer_payout > 0 && (
              <div className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0">
                <dt className="text-[15px]">{t('profile.teamMoney.writerPayout')}</dt>
                <dd className="m-0 text-[15px] font-semibold" dir="ltr">
                  {toman(teamMoney.writer_payout)}
                </dd>
              </div>
            )}
            {writerRates.map(([kind, rate]) => (
              <div
                key={kind}
                className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0"
              >
                <dt className="text-[14px] text-text-2">
                  {t('profile.teamMoney.writerRate', { kind })}
                </dt>
                <dd className="m-0 text-[14px]" dir="ltr">
                  {toman(rate)}
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      )}
      {penalized && penalized.length > 0 && (
        <SectionCard
          id="pay-penalized-tasks"
          variant="panel"
          size="lg"
          title={t('profile.penalizedTasks.title')}
          subtitle={
            data.penalty_cap_percent != null
              ? t('profile.penalizedTasks.cap', { n: f.number(data.penalty_cap_percent) })
              : undefined
          }
        >
          <ul className="m-0 flex list-none flex-col p-0">
            {penalized.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-3 border-t border-hair py-2 text-sm first:border-t-0"
              >
                <span className="min-w-0 truncate">{task.text}</span>
                {task.due && (
                  <span className="flex-none text-xs text-danger">
                    {f.dateShort(dayOf(task.due.slice(0, 10)))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}
