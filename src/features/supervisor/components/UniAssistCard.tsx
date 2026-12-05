import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import type { UniAssist } from '../api';
import { useSaveUniAssist } from '../api/applicationsMutations';

/**
 * The case's one uni-assist login (Germany): entered once here, then every application ticked
 * «از طریق یونی‌اسیست» gets its user name, password and link, also after it changes.
 */
export function UniAssistCard({ caseId, account }: { caseId: number; account: UniAssist }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const [editing, setEditing] = useState(false);
  const saved = account.username !== '';
  const href = safeHref(account.url);

  return (
    <Card aria-labelledby="uni-assist-title" className="flex flex-col gap-3 px-5 py-5 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="uni-assist-title"
          className="m-0 flex items-center gap-2 font-display text-lg font-bold"
        >
          <Icon name="lock" size={20} />
          {t('uniAssist.title')}
        </h2>
        <Button variant="outline" onClick={() => setEditing(true)}>
          {t(saved ? 'uniAssist.edit' : 'uniAssist.add')}
        </Button>
      </div>
      {saved ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-2">
          <span className="flex items-center gap-1">
            <bdi className="font-medium text-text">{account.username}</bdi>
            <CopyButton
              text={account.username}
              tone="muted"
              label={t('logins.copy', { label: t('uniAssist.username') })}
            />
          </span>
          {href && (
            <a href={href} target="_blank" rel="noreferrer" className="text-primary underline">
              {t('uniAssist.open')}
            </a>
          )}
          <span>{t('uniAssist.used', { n: f.number(account.applications) })}</span>
        </div>
      ) : (
        <p className="m-0 text-sm leading-7 text-text-2">{t('uniAssist.empty')}</p>
      )}
      {editing && (
        <UniAssistDialog caseId={caseId} account={account} onClose={() => setEditing(false)} />
      )}
    </Card>
  );
}

function UniAssistDialog({
  caseId,
  account,
  onClose,
}: {
  caseId: number;
  account: UniAssist;
  onClose: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const save = useSaveUniAssist(caseId);
  const [username, setUsername] = useState(account.username);
  const [password, setPassword] = useState(account.password);
  const [url, setUrl] = useState(account.url);
  const urlValid = url.trim() === '' || /^https?:\/\/\S+$/i.test(url.trim());

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('uniAssist.title')}
      subtitle={t('uniAssist.dialogHint')}
      closeLabel={t('close')}
      footer={
        <>
          <Button
            disabled={!urlValid || save.isPending}
            onClick={() =>
              save.mutate(
                { username: username.trim(), password, url: url.trim() },
                {
                  onSuccess: (saved) => {
                    toast.success(t('uniAssist.saved', { n: saved.applications }));
                    onClose();
                  },
                  onError: () => toast.error(t('saveError')),
                },
              )
            }
          >
            {t('uniAssist.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <TextField
        label={t('uniAssist.username')}
        dir="ltr"
        autoComplete="off"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
      />
      <TextField
        label={t('uniAssist.password')}
        dir="ltr"
        autoComplete="off"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <TextField
        label={t('uniAssist.url')}
        dir="ltr"
        inputMode="url"
        placeholder={t('uniAssist.urlPlaceholder')}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        error={urlValid ? undefined : t('uniAssist.urlInvalid')}
      />
    </Dialog>
  );
}
