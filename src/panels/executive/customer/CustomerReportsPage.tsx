import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';
import { Notebook } from '@/components/notes/Notebook';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SelectField, TextAreaField } from '@/components/ui/Choices';
import { FilterTabs } from '@/components/ui/Filters';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import CaseActivityPage from '@/features/supervisor/CaseActivityPage';
import { caseNotebook, type CaseData } from '@/features/supervisor/api';
import { StageChip } from '@/features/supervisor/components/Chips';
import { StageDialog } from '@/features/supervisor/components/StageDialog';
import { ServicesCard } from '@/features/supervisor/components/ServicesCard';
import { toast } from '@/lib/toast';
import {
  CONTRACT_STATUSES,
  customerReportQuery,
  REPORT_PERIODS,
  useChangeContractStatus,
  type ContractState,
  type CustomerWorkspace,
  type ReportPeriod,
} from './api';
import {
  ReportContact,
  ReportCountries,
  ReportEvents,
  ReportHealth,
  ReportNumbers,
  ReportServices,
} from './CustomerReport';

/**
 * How the case is doing at a glance: the verdict, the key numbers, each service's stage, admissions
 * per country, contact and the key events. The customer version hides what is only for the team,
 * so the page can be printed or saved as a PDF for the customer.
 */
export default function CustomerReportsPage() {
  const { t } = useTranslation('executive');
  const {
    case: file,
    contract_state: contract,
    id,
    can_change_contract: editable,
  } = useOutletContext<CustomerWorkspace>();
  const [period, setPeriod] = useState<ReportPeriod>('all');
  const [customer, setCustomer] = useState(false);
  const [history, setHistory] = useState(false);
  const { data, error, isPlaceholderData } = useQuery(customerReportQuery(id, period));
  if (error && !data) throw error;
  if (!file) return null;
  const part = data && !isPlaceholderData ? { report: data, customer } : null;
  return (
    <PageStack>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <FilterTabs
          label={t('workspace.report.period')}
          look="pills"
          value={period}
          onChange={setPeriod}
          options={REPORT_PERIODS.map((value) => ({
            value,
            label: t(`workspace.report.range.${value}`),
          }))}
        />
        <div className="ms-auto flex flex-wrap items-center gap-x-4">
          <Switch
            label={t('workspace.report.customerView')}
            checked={customer}
            onChange={setCustomer}
          />
          <Button variant="outline" onClick={() => window.print()}>
            {t('workspace.report.print')}
          </Button>
        </div>
      </div>
      {customer && <Notice tone="info">{t('workspace.report.customerViewHint')}</Notice>}
      {part ? (
        <>
          <ReportHealth {...part} id={id} />
          <ReportNumbers {...part} />
          <ReportServices {...part} />
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
            <ReportCountries {...part} />
            <ReportContact {...part} />
          </div>
          <ReportEvents {...part} />
        </>
      ) : (
        <SectionCard id="report-loading" title={t('workspace.report.health.label')} variant="panel">
          <SkeletonRows rows={6} />
        </SectionCard>
      )}
      {!customer && (
        <>
          <Button
            variant="outline"
            className="self-start print:hidden"
            aria-expanded={history}
            onClick={() => setHistory((open) => !open)}
          >
            {t(history ? 'workspace.report.hideChanges' : 'workspace.report.allChanges')}
          </Button>
          {history && <CaseActivityPage />}
          {file.services && <ServicesCard caseId={file.id} services={file.services} />}
          <CaseStage file={file} />
          {/* The team's shared notes on the case (the supervisor panel's case file showed them). */}
          <Notebook url={caseNotebook(file.id)} name={file.name.split(' ')[0] ?? file.name} />
          {contract && (
            <ContractStatus
              key={`${contract.status}:${contract.termination_reason ?? ''}`}
              id={id}
              state={contract}
              editable={editable}
            />
          )}
        </>
      )}
    </PageStack>
  );
}

/** The case's stage (documents, writing, applying…), as the supervisor panel's header changed it. */
function CaseStage({ file }: { file: CaseData }) {
  const { t } = useTranslation('supervisor');
  const [open, setOpen] = useState(false);
  return (
    <SectionCard
      id="case-stage"
      title={t('cases.column.stage')}
      variant="panel"
      badge={<StageChip stage={file.stage} />}
    >
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        {t('case.changeStage')}
      </Button>
      <StageDialog
        key={open ? `stage-${file.stage}` : 'stage-closed'}
        caseId={file.id}
        name={file.name}
        stage={file.stage}
        open={open}
        onClose={() => setOpen(false)}
      />
    </SectionCard>
  );
}

function ContractStatus({
  id,
  state,
  editable,
}: {
  id: number;
  state: ContractState;
  editable: boolean;
}) {
  const { t } = useTranslation('executive');
  const [status, setStatus] = useState(state.status);
  const [reason, setReason] = useState(state.termination_reason ?? '');
  const change = useChangeContractStatus(id);
  const terminating = status === 'terminated';
  const changed =
    status !== state.status || (terminating && reason.trim() !== (state.termination_reason ?? ''));
  return (
    <SectionCard
      id="case-management"
      title={t('workspace.management')}
      variant="panel"
      badge={
        <Chip tone={state.status === 'accepted' ? 'good' : 'neutral'}>
          {t(`workspace.contractStatus.${state.status}`)}
        </Chip>
      }
    >
      {editable ? (
        <form
          className="flex max-w-lg flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!changed || (terminating && !reason.trim())) return;
            change.mutate(
              { status, termination_reason: terminating ? reason.trim() : null },
              {
                onSuccess: () => toast.success(t('workspace.statusSaved')),
                onError: () => toast.error(t('workspace.saveError')),
              },
            );
          }}
        >
          <SelectField
            label={t('workspace.status')}
            value={status}
            options={CONTRACT_STATUSES.map((value) => ({
              value,
              label: t(`workspace.contractStatus.${value}`),
            }))}
            onChange={setStatus}
          />
          {terminating && (
            <TextAreaField
              label={t('workspace.terminationReason')}
              value={reason}
              maxLength={4000}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
          <Button
            type="submit"
            className="self-start"
            variant={terminating ? 'danger' : 'primary'}
            disabled={!changed || change.isPending || (terminating && !reason.trim())}
          >
            {t(terminating ? 'workspace.disablePanel' : 'workspace.saveStatus')}
          </Button>
        </form>
      ) : null}
    </SectionCard>
  );
}
