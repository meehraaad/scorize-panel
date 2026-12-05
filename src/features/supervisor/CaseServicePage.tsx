import { useSuspenseQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionCard } from '@/components/ui/SectionCard';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { openCaseChat } from '@/lib/supervisor/caseChats';
import {
  applicationsQuery,
  ASSIGN_PERMISSION,
  caseQuery,
  serviceQuery,
  serviceTitle,
  type CaseApplication,
  type ServiceDetail,
} from './api';
import { ApplicationDialog } from './components/ApplicationDialog';
import { ApplicationTable } from './components/ApplicationTable';
import { BotBar } from './components/BotBar';
import { ProfessorEmails } from './components/ProfessorEmails';
import { UniAssistCard } from './components/UniAssistCard';
import { uniAssistSwitch } from './components/uniAssistSwitch';
import { OwnerDialog, StagePicker, VisaResults } from './components/ServicesCard';
import { casePath } from './paths';
import { useCaseId } from './useCaseId';

/**
 * One service's tab of a case file (SVC9): who owns it, its conversation, where it stands among
 * its stages, and the tool its kind works with. The tools are the panel's existing ones, gathered
 * under the service: admission = that country's applications, correspondence = the professors'
 * email bot, visa = the visa results. Mockup «خدمت‌ها» board Main.
 */
export default function CaseServicePage() {
  const id = useCaseId();
  const service = Number(useParams()['service']);
  const { data: file } = useSuspenseQuery(caseQuery(id));
  const { data } = useSuspenseQuery(serviceQuery(id, service));
  return <CaseService caseId={id} name={file?.name ?? ''} detail={data} />;
}

export function CaseService({
  caseId,
  name,
  detail,
  children,
  hideDefaultTool = false,
}: {
  caseId: number;
  name: string;
  detail: ServiceDetail;
  children?: ReactNode;
  hideDefaultTool?: boolean;
}) {
  const { t } = useTranslation('supervisor');
  const user = useUser();
  const manager = hasPermission(user, ASSIGN_PERMISSION);
  const [choosing, setChoosing] = useState(false);
  const { service } = detail;
  const title = serviceTitle(service);

  return (
    <PageStack>
      <SectionCard
        id="service-tab"
        variant="panel"
        title={title}
        badge={
          service.status === 'open' ? undefined : (
            <Chip tone="neutral" small>
              {t(service.status === 'paused' ? 'services.paused' : 'serviceTab.closed')}
            </Chip>
          )
        }
        subtitle={
          service.owner ? (
            t('serviceTab.owner', { name: service.owner.name })
          ) : (
            <Chip tone="warn" small>
              {t('services.noOwner')}
            </Chip>
          )
        }
        end={
          <span className="flex flex-wrap gap-2">
            <Button onClick={() => openCaseChat(caseId, name, `service/${String(service.id)}`)}>
              <Icon name="chat" size={18} />
              {t('serviceTab.conversation')}
            </Button>
            {(manager || detail.assignable) && service.status !== 'closed' && (
              <Button variant="outline" onClick={() => setChoosing(true)}>
                {t(service.owner ? 'services.change' : 'services.choose', { service: title })}
              </Button>
            )}
          </span>
        }
      >
        <Stages detail={detail} />
        {detail.follows_case && (
          <p className="m-0 text-sm leading-6 text-text-2">{t('services.stage.followsCase')}</p>
        )}
        {detail.editable && <StagePicker caseId={caseId} detail={detail} />}
      </SectionCard>
      {children}
      {!hideDefaultTool && <Tool caseId={caseId} detail={detail} />}
      {choosing && (
        <OwnerDialog caseId={caseId} service={service} onClose={() => setChoosing(false)} />
      )}
    </PageStack>
  );
}

const STEP_STATES = ['done', 'now', 'ahead'] as const;

/** The kind's stages as a stepper: a filled circle when done, a ringed dot where it is now, hollow ahead. */
function Stages({ detail }: { detail: ServiceDetail }) {
  const { t } = useTranslation('supervisor');
  if (detail.stages.length === 0) return null;
  const now = detail.stages.findIndex((stage) => stage.key === detail.service.stage?.key);
  const last = detail.stages.length - 1;
  return (
    <ol aria-label={t('serviceTab.stages')} className="m-0 flex list-none p-0 pt-2">
      {detail.stages.map((stage, index) => {
        const state = STEP_STATES[Math.sign(index - now) + 1] ?? STEP_STATES[2];
        return (
          <li
            key={stage.key}
            aria-current={state === 'now' ? 'step' : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-2 text-center"
          >
            {index < last && (
              <span
                aria-hidden="true"
                className={`absolute start-1/2 top-[15px] h-[3px] w-full rounded-full ${
                  state === 'done' ? 'bg-primary' : 'bg-line-2'
                }`}
              />
            )}
            <span
              className={`relative z-10 flex size-8 items-center justify-center rounded-full ${
                state === 'done'
                  ? 'bg-primary text-on-primary'
                  : state === 'now'
                    ? 'bg-surface shadow-[inset_0_0_0_3px_var(--primary),0_0_0_6px_var(--tint)]'
                    : 'bg-surface shadow-[inset_0_0_0_2px_var(--line-2)]'
              }`}
            >
              {state === 'done' && <Icon name="check" size={16} />}
              {state === 'now' && <span className="size-2.5 rounded-full bg-primary" />}
            </span>
            <span
              className={`text-label ${
                state === 'now'
                  ? 'font-extrabold text-primary-text'
                  : state === 'done'
                    ? 'text-text'
                    : 'text-text-2'
              }`}
            >
              {stage.name}
            </span>
            <span className={`text-label ${state === 'now' ? 'text-primary-text' : 'text-text-2'}`}>
              {state === 'ahead' ? (
                <span className="invisible">.</span>
              ) : (
                t(`serviceTab.state.${state}`)
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The tool of the service's kind; a kind without one works by its stages alone. */
function Tool({ caseId, detail }: { caseId: number; detail: ServiceDetail }) {
  const { t } = useTranslation('supervisor');
  const { service } = detail;
  if (detail.visa)
    return (
      <Card className="p-5 lg:p-7">
        <VisaResults caseId={caseId} detail={detail} />
      </Card>
    );
  if (service.kind === 'admission') return <Admission caseId={caseId} detail={detail} />;
  if (service.kind === 'correspondence') return <Correspondence caseId={caseId} />;
  if (service.kind === 'search')
    return (
      <SectionCard id="service-tool" variant="panel" title={t('serviceTab.tool.search')}>
        <p className="m-0 text-sm leading-7 text-text-2">{t('serviceTab.searchSoon')}</p>
      </SectionCard>
    );
  return null;
}

/** An admission service: its country's applications, and adding one for that country. */
function Admission({ caseId, detail }: { caseId: number; detail: ServiceDetail }) {
  const { t } = useTranslation('supervisor');
  const { data } = useSuspenseQuery(applicationsQuery(caseId));
  const { service } = detail;
  // undefined: closed; null: a new application.
  const [editing, setEditing] = useState<CaseApplication | null | undefined>(undefined);
  // An older Django sends no country: every application is shown.
  const applications = data.applications.filter(
    (app) => app.country === undefined || !service.country || app.country === service.country,
  );

  return (
    <Card aria-labelledby="service-tool">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-2 lg:px-8 lg:pt-7">
        <h2 id="service-tool" className="m-0 font-display text-xl font-bold">
          {service.country
            ? t('serviceTab.tool.admissionIn', { country: service.country })
            : t('serviceTab.tool.admission')}
        </h2>
        <span className="flex flex-wrap gap-2">
          <Link to={casePath(caseId, 'applications')} className={buttonClass('outline')}>
            {t('serviceTab.allApplications')}
          </Link>
          {service.status !== 'closed' && (
            <Button onClick={() => setEditing(null)}>
              <Icon name="plus" size={18} />
              {t('applications.add')}
            </Button>
          )}
        </span>
      </div>
      {applications.length === 0 ? (
        <EmptyState variant="padded">
          {service.country
            ? t('serviceTab.noApplications', { country: service.country })
            : t('applications.empty')}
        </EmptyState>
      ) : (
        <ApplicationTable applications={applications} onEdit={setEditing} />
      )}
      {data.uni_assist?.available && service.country === data.uni_assist.country && (
        <div className="px-5 pb-5 lg:px-8">
          <UniAssistCard caseId={caseId} account={data.uni_assist} />
        </div>
      )}
      <ApplicationDialog
        key={editing === undefined ? 'closed' : `app-${String(editing?.id ?? 'new')}`}
        caseId={caseId}
        application={editing ?? null}
        {...(service.country ? { service: service.id } : {})}
        {...uniAssistSwitch(data, editing, service.country)}
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
      />
    </Card>
  );
}

/** A correspondence service: the professors' email bot of the case and the emails it sent. */
function Correspondence({ caseId }: { caseId: number }) {
  const { data } = useSuspenseQuery(applicationsQuery(caseId));
  return (
    <>
      <BotBar caseId={caseId} bot={data.bot} />
      <ProfessorEmails caseId={caseId} replied={data.emails.replied} />
    </>
  );
}
