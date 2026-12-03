import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';
import { Chip } from '@/components/ui/Chip';
import { PageStack } from '@/components/ui/PageColumns';
import { CustomerInfoEditor } from '@/features/sales/CustomerInfoPage';
import { workspaceInfoQuery, workspaceInfoSource, type CustomerWorkspace } from './api';

export default function CustomerInformationPage() {
  const workspace = useOutletContext<CustomerWorkspace>();
  return workspace.case ? <CustomerInformation workspace={workspace} /> : null;
}

function CustomerInformation({ workspace }: { workspace: CustomerWorkspace }) {
  const { id, can_edit_information: canEdit } = workspace;
  const { data } = useSuspenseQuery(workspaceInfoQuery(id));
  const { t } = useTranslation('executive');
  return (
    <PageStack>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-5 py-3.5 text-small shadow-[inset_0_0_0_1px_var(--hair)]">
        <Chip tone={canEdit ? 'good' : 'neutral'} small>
          {t(canEdit ? 'workspace.info.autosave' : 'workspace.info.readOnly')}
        </Chip>
        <span className="text-text-2">{t('workspace.info.note')}</span>
      </div>
      <CustomerInfoEditor
        key={id}
        id={id}
        initial={data}
        source={workspaceInfoSource(id)}
        readOnly={!canEdit}
      />
    </PageStack>
  );
}
