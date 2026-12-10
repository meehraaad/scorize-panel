import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import { Link } from 'react-router';
import { SectionCard } from '@/components/ui/SectionCard';
import { casePath } from './paths';
import {
  handoffsQuery,
  serviceTitle,
  useAssignSupervisor,
  type HandoffCase,
  type HandoffSupervisor,
  type UnassignedService,
  type UnassignedServices,
} from './api';
import { CancelHandoffDialog } from './components/CancelHandoffDialog';
import { OwnerDialog } from './components/ServicesCard';

const PAYMENT_TONE: Record<NonNullable<HandoffCase['prepayment']>['status'], ChipTone> = {
  unpaid: 'warn',
  review: 'info',
  declined: 'danger',
  paid: 'good',
};

/**
 * New cases from approved sales offers, waiting for a supervisor (SV18–SV20). A case can be
 * assigned once the signed contract is uploaded and the prepayment paid; that starts it. One that
 * won't start is cancelled with a reason, unless its prepayment is paid (refunded in the admin).
 */
export default function HandoffsPage() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const { data } = useSuspenseQuery(handoffsQuery);
  const ready = data.results.filter((item) => item.state === 'supervisor').length;

  return (
    <PageStack>
      <PageHeader
        title={t('handoffs.title')}
        subtitle={
          data.results.length
            ? t('handoffs.subtitle', {
                n: f.number(data.results.length),
                ready: f.number(ready),
              })
            : t('handoffs.subtitleNone')
        }
      />
      {data.results.length === 0 ? (
        <EmptyState variant="card">{t('handoffs.empty')}</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {data.results.map((item) => (
            <li key={item.case}>
              <HandoffRow item={item} supervisors={data.supervisors} />
            </li>
          ))}
        </ul>
      )}
      {data.unassigned_services && <Unassigned data={data.unassigned_services} />}
    </PageStack>
  );
}

/**
 * Open services nobody owns yet (SVC2): the manager chooses each one's owner here, or opens the
 * case. A case's new services also give the managers a task until they all have one.
 */
function Unassigned({ data }: { data: UnassignedServices }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const [editing, setEditing] = useState<UnassignedService | null>(null);
  return (
    <SectionCard
      id="unassigned-services"
      title={t('services.unassigned.title')}
      end={
        data.count > 0 && (
          <span className="text-sm text-text-2">
            {t('services.unassigned.count', { n: f.number(data.count) })}
          </span>
        )
      }
    >
      {data.results.length === 0 ? (
        <EmptyState>{t('services.unassigned.empty')}</EmptyState>
      ) : (
        <ul className="m-0 list-none p-0 pb-2">
          {data.results.map((service) => (
            <li
              key={service.id}
              className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 shadow-[inset_0_1px_0_var(--hair)] lg:px-8"
            >
              <Link
                to={casePath(service.case)}
                className="inline-flex min-h-11 flex-[1_1_180px] items-center font-medium text-primary-text hover:underline"
              >
                {service.case_name}
              </Link>
              <span className="flex-[1_1_160px] text-sm text-text-2">{serviceTitle(service)}</span>
              <Button
                variant="outline"
                aria-label={t('services.unassigned.chooseFor', {
                  service: serviceTitle(service),
                  name: service.case_name,
                })}
                onClick={() => setEditing(service)}
              >
                {t('services.unassigned.choose')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <OwnerDialog caseId={editing.case} service={editing} onClose={() => setEditing(null)} />
      )}
    </SectionCard>
  );
}

function HandoffRow({
  item,
  supervisors,
}: {
  item: HandoffCase;
  supervisors: HandoffSupervisor[];
}) {
  const { t } = useTranslation('supervisor');
  const { t: tc } = useTranslation();
  const f = useFormat();
  const assign = useAssignSupervisor();
  const [chosen, setChosen] = useState(String(item.suggested ?? supervisors[0]?.id ?? ''));
  const [cancelling, setCancelling] = useState(false);
  const ready = item.state === 'supervisor';
  const money = item.prepayment?.status === 'paid' || item.prepayment?.status === 'review';
  const titleId = `handoff-${String(item.case)}`;

  const submit = () => {
    const person = supervisors.find((entry) => String(entry.id) === chosen);
    if (!person) return;
    assign.mutate(
      { id: item.case, supervisor: person.id },
      {
        onSuccess: () =>
          toast.success(t('handoffs.done', { name: item.name, supervisor: person.name })),
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t(
                  (error.body as { code?: string } | null)?.code === 'started'
                    ? 'handoffs.started'
                    : 'handoffs.notReady',
                )
              : t('saveError'),
          ),
      },
    );
  };

  return (
    <Card aria-labelledby={titleId} className="flex flex-col gap-4 p-5 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="m-0 text-lg font-bold">
            {item.name}
          </h2>
          <span className="text-sm text-text-2">
            {f.list([
              ...item.features.map((key) => t(`handoffs.feature.${key}`)),
              ...item.degrees.map((degree) => tc(`degree.${degree}`)),
            ])}
            {' · '}
            {f.list(item.countries)}
          </span>
          <span className="text-xs text-text-2">
            {t('handoffs.meta', {
              seller: item.seller || t('handoffs.noSeller'),
              when: item.approved_at ? f.timeAgo(item.approved_at) : '',
              amount: f.price(item.amount, item.currency ?? null, (amount) =>
                t('handoffs.toman', { amount }),
              ),
            })}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {item.steps && (
            <Chip tone={item.steps.agreed ? 'good' : 'neutral'} small>
              {t(item.steps.agreed ? 'handoffs.agreed' : 'handoffs.notAgreed')}
            </Chip>
          )}
          <Chip tone={item.scans.length ? 'good' : 'warn'} small>
            {item.scans.length ? t('handoffs.signed') : t('handoffs.notSigned')}
          </Chip>
          {item.prepayment && (
            <Chip tone={PAYMENT_TONE[item.prepayment.status]} small>
              {t(`handoffs.payment.${item.prepayment.status}`)}
            </Chip>
          )}
        </div>
      </div>

      {item.scans.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm">
          {item.scans.map((scan, index) => (
            <li key={scan.id}>
              <a
                href={safeHref(scan.url) ?? '#'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center text-primary-text underline"
              >
                {t('handoffs.scan', { n: f.number(index + 1) })}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] flex-1">
          <SelectField
            label={t('handoffs.supervisor')}
            value={chosen}
            onChange={setChosen}
            hint={item.suggested === null ? undefined : t('handoffs.suggested')}
            options={supervisors.map((person) => ({
              value: String(person.id),
              label: t('handoffs.option', {
                name: person.name,
                n: f.number(person.active),
                countries: person.countries.length
                  ? f.list(person.countries)
                  : t('handoffs.anyCountry'),
              }),
            }))}
          />
        </div>
        <Button disabled={!ready || !chosen || assign.isPending} onClick={submit}>
          {t('handoffs.assign')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {item.state !== 'supervisor' ? (
          <span className="text-xs text-text-2">{t(`handoffs.waiting.${item.state}`)}</span>
        ) : (
          <span />
        )}
        <Button
          variant="danger"
          disabled={money}
          onClick={() => setCancelling(true)}
          aria-describedby={money ? `${titleId}-paid` : undefined}
        >
          {t('handoffs.cancel.open', { name: item.name })}
        </Button>
      </div>
      {money && (
        <span id={`${titleId}-paid`} className="text-xs text-text-2">
          {t('handoffs.cancel.paid')}
        </span>
      )}
      <CancelHandoffDialog item={item} open={cancelling} onClose={() => setCancelling(false)} />
    </Card>
  );
}
