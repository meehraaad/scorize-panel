import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import { Facts } from '../components/Facts';
import { MeHero } from '../components/FileSummary';
import { CONTRACT_TONE, dayOf } from '../format';
import { myOverviewQuery, type StaffOverview } from '../profileApi';

/** «اطلاعات من»: my work details and contract (phase 7 adds personal details and documents). */
export default function InfoPage() {
  const { t } = useTranslation('hr');
  const { data: overview } = useSuspenseQuery(myOverviewQuery());
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="sr-only">{t('me.tab.work')}</h1>
      <MeHero work={overview.work} />
      <MyWorkTab overview={overview} />
    </div>
  );
}

function MyWorkTab({ overview }: { overview: StaffOverview }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { work } = overview;
  const latin = (value: string | null) => (value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '');
  const contractHref = work.contract?.file ? safeHref(work.contract.file) : null;
  return (
    <div className="flex flex-col gap-4">
      <SectionCard id="me-work-info" title={t('person.workContact')} variant="panel">
        <Facts
          label={t('person.workContact')}
          rows={[
            [t('form.position'), work.position?.name ?? ''],
            [t('staff.manager', { name: '' }).replace(/:\s*$/, ''), work.manager?.name ?? ''],
            [t('info.work_email'), latin(work.work_email)],
            [t('info.office_extension'), latin(work.office_extension)],
            [t('info.mobile_extension'), latin(work.mobile_extension)],
            [t('person.personnelCode'), latin(work.personnel_code)],
            [t('person.entryDate'), work.entry_date ? f.date(dayOf(work.entry_date)) : ''],
            [
              t('person.devices'),
              work.devices.length > 0 ? f.list(work.devices.map((num) => f.number(num))) : '',
            ],
          ]}
        />
      </SectionCard>
      <SectionCard id="me-contract" title={t('person.contracts')} variant="panel">
        {!work.contract ? (
          <EmptyState variant="inset">{t('person.noContracts')}</EmptyState>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 py-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Chip tone={CONTRACT_TONE[work.contract.kind]} small>
                {t(`contract.${work.contract.kind}`)}
              </Chip>
              <span className="text-sm text-text-2">
                {work.contract.end
                  ? t('person.range', {
                      from: f.date(dayOf(work.contract.start)),
                      to: f.date(dayOf(work.contract.end)),
                    })
                  : t('person.from', { from: f.date(dayOf(work.contract.start)) })}
              </span>
            </div>
            {contractHref && (
              <a
                href={contractHref}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-primary-text"
              >
                {t('profile.contractFile')}
              </a>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
