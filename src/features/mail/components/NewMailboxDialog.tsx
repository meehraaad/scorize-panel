import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { ApiError, NetworkError } from '@/lib/api/client';
import { toast } from '@/lib/toast';
import {
  FIRST_MAILBOXES,
  mailboxesQuery,
  serversQuery,
  type Mailbox,
  type MailboxApplicant,
} from '../api';
import { useCreateMailbox, useRefreshServer } from '../mutations';
import { quotaOf, useFailure } from '../format';
import { ApplicantPicker, PasswordReveal, QuotaField } from './fields';
import { MailboxDialog } from './MailboxDialog';

/** Django's 409 for an address an earlier try made on the server whose answer was lost. */
function foundOnServer(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = error.body as { code?: unknown; mailbox?: Mailbox } | null;
  return body?.code === 'found_on_server' && body.mailbox ? body.mailbox : null;
}

/** As `mail-admin` and Django accept: letters, digits and . _ -, starting and ending with a letter or digit. */
const LOCAL_PART = /^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/i;

/** Makes a mailbox on one of our servers; the answer's password is shown here once. */
export function NewMailboxDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mail');
  const { data: servers } = useSuspenseQuery(serversQuery);
  const active = servers.filter((server) => server.is_active);
  const create = useCreateMailbox();
  const failure = useFailure();
  const [serverId, setServerId] = useState(String(active[0]?.id ?? ''));
  const [local, setLocal] = useState('');
  const [applicant, setApplicant] = useState<MailboxApplicant | null>(null);
  const [quota, setQuota] = useState('default');
  const [bot, setBot] = useState(true);
  const [writing, setWriting] = useState(false);
  const [checked, setChecked] = useState(false);
  const [made, setMade] = useState<{ address: string; password: string } | null>(null);
  /** The address whose answer never came (timeout): it may have been made anyway. */
  const [lost, setLost] = useState<string | null>(null);
  /** A mailbox that turned out to exist already: its own dialog takes over. */
  const [found, setFound] = useState<number | null>(null);
  const client = useQueryClient();
  const refresh = useRefreshServer();
  const server = active.find((item) => String(item.id) === serverId);

  const localError = checked && !LOCAL_PART.test(local.trim()) ? t('create.localError') : undefined;
  const applicantError =
    checked && (bot || writing) && !applicant ? t('create.needApplicant') : undefined;

  const submit = () => {
    setChecked(true);
    if (!server || !LOCAL_PART.test(local.trim()) || ((bot || writing) && !applicant)) return;
    const quotaMb = quotaOf(quota);
    const address = `${local.trim().toLowerCase()}@${server.domain}`;
    setLost(null);
    create.mutate(
      {
        server: server.id,
        local_part: local.trim().toLowerCase(),
        applicant: applicant?.id ?? null,
        ...(quotaMb === undefined ? {} : { quota_mb: quotaMb }),
        use_for_bot: bot,
        use_for_writing: writing,
      },
      {
        onSuccess: (mailbox) => {
          toast.success(t('create.done', { address: mailbox.address }));
          setMade({ address: mailbox.address, password: mailbox.password });
        },
        onError: (error) => {
          const mailbox = foundOnServer(error);
          if (mailbox) {
            toast.info(t('create.foundOnServer', { address: mailbox.address }));
            setFound(mailbox.id);
          } else if (error instanceof NetworkError) setLost(address);
          else
            toast.error(
              error instanceof ApiError && error.status === 409
                ? t('create.taken')
                : failure(error),
            );
        },
      },
    );
  };

  /** After a timeout: reads the server's list again, then opens the address if it is there. */
  const check = async () => {
    if (!server || !lost) return;
    // A failed refresh still leaves the rows saved here to look in.
    await refresh.mutateAsync(server.id).catch(() => null);
    const page = await client
      .query(mailboxesQuery({ ...FIRST_MAILBOXES, server: String(server.id), search: lost }))
      .catch(() => null);
    const row = page?.results.find((item) => item.address === lost);
    if (row) {
      toast.info(t('create.foundOnServer', { address: row.address }));
      setFound(row.id);
    } else if (page) {
      toast.info(t('create.notFound', { address: lost }));
      setLost(null);
    } else toast.error(t('saveError'));
  };

  if (found !== null) return <MailboxDialog id={found} onClose={onClose} />;

  if (made)
    return (
      <Dialog
        open
        onClose={onClose}
        title={t('password.title', { address: made.address })}
        closeLabel={t('close')}
        footer={<Button onClick={onClose}>{t('close')}</Button>}
      >
        <PasswordReveal password={made.password} />
      </Dialog>
    );

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('create.title')}
      closeLabel={t('close')}
      footer={
        <>
          <Button disabled={create.isPending || refresh.isPending || !server} onClick={submit}>
            {t('create.submit')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      {active.length > 1 && (
        <SelectField
          label={t('create.server')}
          value={serverId}
          onChange={setServerId}
          options={active.map((item) => ({ value: String(item.id), label: item.name }))}
        />
      )}
      <TextField
        label={t('create.local')}
        hint={t('create.localHint')}
        error={localError}
        dir="ltr"
        autoComplete="off"
        spellCheck={false}
        value={local}
        onChange={(event) => setLocal(event.target.value)}
      />
      {server && (
        <p className="m-0 -mt-2 text-sm text-text-2">
          {t('create.address')}{' '}
          <bdi dir="ltr" className="font-medium text-text">
            {`${local.trim().toLowerCase() || '…'}@${server.domain}`}
          </bdi>
        </p>
      )}
      <ApplicantPicker value={applicant} onChange={setApplicant} error={applicantError} />
      <QuotaField value={quota} onChange={setQuota} defaultMb={server?.default_quota_mb ?? 1024} />
      {create.isPending && <Notice tone="info">{t('create.making')}</Notice>}
      {lost && !create.isPending && (
        <Notice tone="warn">
          <p className="m-0">
            <Trans
              ns="mail"
              i18nKey="create.lost"
              values={{ address: lost }}
              components={{ address: <bdi dir="ltr" className="font-medium whitespace-nowrap" /> }}
            />
          </p>
          <Button
            variant="outline"
            className="mt-2"
            disabled={refresh.isPending}
            onClick={() => void check()}
          >
            {refresh.isPending ? t('create.checking') : t('create.check')}
          </Button>
        </Notice>
      )}
      <div className="flex flex-col">
        <Switch
          label={t('use.bot')}
          description={t('use.botHint')}
          checked={bot}
          onChange={setBot}
        />
        <Switch
          label={t('use.writing')}
          description={t('use.writingHint')}
          checked={writing}
          onChange={setWriting}
        />
      </div>
    </Dialog>
  );
}
