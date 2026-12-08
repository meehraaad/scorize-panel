import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { QuerySection } from '@/components/ui/QuerySection';
import {
  FIRST_READY_KIND,
  READY_SCOPES,
  READY_TABS,
  readyMessagesQuery,
  type ReadyScope,
  type ReadyTab,
  type ReadyMessage,
} from './api';
import { PersonalMessageDialog } from './components/PersonalMessageDialog';
import { ReadyMessageDialog } from './components/ReadyMessageDialog';

/**
 * Making ready messages: the sellers' (WhatsApp, Telegram and SMS from a customer's page), the
 * ticket replies (the tickets' composer), or one for both. Each fills in its variables (the
 * customer's and the sender's names, the customer's session, the last summary…) for the customer.
 * Colleagues' own messages (made in their settings) are listed too, with who made each: to read
 * only, since only their maker changes them.
 */
export default function ReadyMessagesPage() {
  const { t } = useTranslation('messages');
  const [kind, setKind] = useState<ReadyTab>(FIRST_READY_KIND);
  const [scope, setScope] = useState<ReadyScope>('all');
  const [open, setOpen] = useState<ReadyMessage | 'new' | null>(null);
  const { data, isPending, error, refetch } = useQuery(readyMessagesQuery(kind, scope));
  const empty =
    scope === 'all'
      ? t('ready.empty')
      : scope === 'shared'
        ? t('ready.emptyScope.shared')
        : t(`ready.emptyScope.personal.${kind}`);
  /** Who made it: a colleague (their own message), whoever saved it first, else management. */
  const madeBy = (message: ReadyMessage) => {
    const maker = message.owner ?? message.created_by;
    return maker ? t('ready.madeBy', { name: maker.name }) : t('ready.madeByManagement');
  };

  return (
    <PageStack>
      <PageHeader
        title={t('ready.title')}
        subtitle={t('ready.subtitle')}
        actions={
          <Button onClick={() => setOpen('new')}>
            <Icon name="plus" size={18} />
            {t('ready.add')}
          </Button>
        }
      />
      <FilterTabs
        label={t('ready.kinds')}
        value={kind}
        onChange={setKind}
        options={READY_TABS.map((value) => ({ value, label: t(`ready.kind.${value}`) }))}
      />
      <FilterTabs
        label={t('ready.scopes')}
        value={scope}
        onChange={setScope}
        options={READY_SCOPES.map((value) => ({ value, label: t(`ready.scope.${value}`) }))}
      />
      <Card aria-label={t(`ready.kind.${kind}`)} aria-busy={isPending}>
        <p className="m-0 px-5 pt-5 text-sm leading-7 text-text-2 lg:px-8">
          {t(`ready.where.${kind}`)}
        </p>
        <QuerySection pending={isPending} error={error} retry={() => void refetch()}>
          {data?.length === 0 ? (
            <EmptyState variant="padded">{empty}</EmptyState>
          ) : (
            <ul className="m-0 list-none p-0 pt-3">
              {data?.map((message) => (
                <li key={message.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(message)}
                    aria-label={t('ready.open', { title: message.title })}
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-start shadow-[inset_0_1px_0_var(--hair)] hover:bg-canvas lg:px-8"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-semibold">{message.title}</span>
                      <span className="truncate text-[13px] text-text-2">{message.text}</span>
                      <span className="flex flex-wrap items-center gap-2 text-[12px] text-text-3">
                        {madeBy(message)}
                        {message.owner && (
                          <Chip tone="primary" small>
                            {t('ready.personal')}
                          </Chip>
                        )}
                      </span>
                    </span>
                    {message.kind === 'both' && (
                      <Chip tone="info" small>
                        {t(`ready.alsoIn.${kind}`)}
                      </Chip>
                    )}
                    <Chip tone={message.is_active ? 'good' : 'warn'} dot small>
                      {t(message.is_active ? 'ready.on' : 'ready.off')}
                    </Chip>
                    <Icon name="chevronEnd" size={18} className="text-text-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </QuerySection>
        <div className="h-3" />
      </Card>
      {open !== null && open !== 'new' && open.owner ? (
        <PersonalMessageDialog message={open} owner={open.owner} onClose={() => setOpen(null)} />
      ) : (
        open && (
          <ReadyMessageDialog
            tab={kind}
            message={open === 'new' ? null : open}
            onClose={() => setOpen(null)}
          />
        )
      )}
    </PageStack>
  );
}
