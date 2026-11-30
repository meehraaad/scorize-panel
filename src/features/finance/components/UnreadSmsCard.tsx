import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { api } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { FINANCE_API, unreadSmsQuery, type BankSmsText } from '../api';
import { financeError } from '../errors';

/**
 * «پیامک‌های خوانده‌نشده», for `can_view_bank_sms`: the messages no active template or account
 * read (lang `sms/`). The list has no text; «دیدن متن» fetches one message's text, which the server
 * logs, and keeps it only on screen (no cache). «ساخت قالب از این پیام» opens a new template with
 * it as the sample, to sanitise before saving.
 */
export function UnreadSmsCard({ onUse }: { onUse: (text: string) => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data, isError, refetch } = useQuery(unreadSmsQuery);
  const [shown, setShown] = useState<BankSmsText | null>(null);
  const read = useMutation({
    mutationFn: (id: number) => api<BankSmsText>(`${FINANCE_API}/sms/${String(id)}/`),
    gcTime: 0,
    onSuccess: setShown,
    onError: (error) => toast.error(t(financeError(error))),
  });
  if (isError)
    return (
      <Card className="flex flex-col gap-2 p-5">
        <h2 className="m-0 text-base font-bold">{t('unreadSms.title')}</h2>
        <p className="m-0 text-sm text-danger">
          {t('unreadSms.error')}{' '}
          <button
            type="button"
            onClick={() => void refetch()}
            className="font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            {t('expense.retry')}
          </button>
        </p>
      </Card>
    );
  if (!data) return null;
  return (
    <Card aria-labelledby="unread-sms-title" className="flex flex-col gap-3 p-5">
      <h2 id="unread-sms-title" className="m-0 text-base font-bold">
        {t('unreadSms.title')}
      </h2>
      {data.count === 0 ? (
        <p className="m-0 text-sm text-text-2">{t('unreadSms.empty')}</p>
      ) : (
        <>
          <p className="m-0 text-xs leading-6 text-text-2">{t('unreadSms.hint')}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.results.map((sms) => (
              <li key={sms.id} className="flex flex-col gap-2 rounded-2xl bg-canvas p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold">{sms.device}</span>
                    <span className="text-xs text-text-2">{f.timeAgo(sms.received_at)}</span>
                  </span>
                  {sms.has_text && shown?.id !== sms.id && (
                    <IconButton
                      icon="eye"
                      tone="muted"
                      aria-label={t('unreadSms.show')}
                      disabled={read.isPending}
                      onClick={() => read.mutate(sms.id)}
                    />
                  )}
                  {!sms.has_text && (
                    <span className="text-xs text-text-2">{t('unreadSms.cleared')}</span>
                  )}
                </div>
                {shown?.id === sms.id && shown.text && (
                  <>
                    <pre
                      dir="auto"
                      className="m-0 rounded-xl bg-surface p-3 font-sans text-sm leading-7 whitespace-pre-wrap"
                    >
                      {shown.text}
                    </pre>
                    <Button
                      variant="outline"
                      className="self-start"
                      onClick={() => onUse(shown.text ?? '')}
                    >
                      {t('unreadSms.use')}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {data.count > data.results.length && (
            <p className="m-0 text-xs text-text-2">
              {t('unreadSms.more', { n: f.number(data.count - data.results.length) })}
            </p>
          )}
        </>
      )}
    </Card>
  );
}
