import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { TextAreaField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { uploadFile } from '@/lib/upload';
import { safeHref } from '@/lib/url';
import { HR_API } from '../api';
import { Facts } from '../components/Facts';
import { CONTRACT_TONE, dayOf } from '../format';
import { myInfoQuery, myOverviewQuery, type MyInfo, type OverviewWork } from '../profileApi';
import { useCorrection } from './api';

const DAY = 86_400_000;

/**
 * «اطلاعات من» (artboard «من · اطلاعات من»): my contract, my work and personal details (the IBAN
 * masked; only its last four digits reach the panel), internal contacts and the documents every file
 * keeps, with my own upload of a missing one and a correction request to HR for the rest.
 */
export default function InfoPage() {
  const { t } = useTranslation('hr');
  const { data: overview } = useSuspenseQuery(myOverviewQuery());
  const { data: info } = useSuspenseQuery(myInfoQuery);
  const { work } = overview;
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="sr-only">{t('me.tab.work')}</h1>
      <ContractBand work={work} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5">
        <Details work={work} info={info} />
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Contacts work={work} info={info} />
          <Documents info={info} />
        </div>
      </div>
    </div>
  );
}

/** «قرارداد شما»: its kind, how long is left and how far through it I am, and its file. */
function ContractBand({ work }: { work: OverviewWork }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const contract = work.contract;
  if (!contract) {
    return (
      <section
        aria-label={t('meInfo.contract')}
        className="rounded-card-sm bg-surface px-5 py-4 text-sm text-text-2 shadow-panel lg:rounded-card lg:px-8"
      >
        {t('person.noContracts')}
      </section>
    );
  }
  const start = dayOf(contract.start);
  const end = contract.end ? dayOf(contract.end) : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const left = end ? Math.max(0, Math.round((end.getTime() - today.getTime()) / DAY)) : null;
  const through =
    end && end > start
      ? Math.min(
          100,
          Math.max(
            0,
            ((today.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100,
          ),
        )
      : null;
  const href = contract.file ? safeHref(contract.file) : null;
  return (
    <section
      aria-label={t('meInfo.contract')}
      className="flex flex-col gap-3 rounded-card-sm bg-surface px-5 py-4 shadow-panel lg:rounded-card lg:px-8 lg:py-5"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-[15px] font-bold">{t('meInfo.contract')}</span>
        <Chip tone={CONTRACT_TONE[contract.kind]} small>
          {left === null
            ? t(`contract.${contract.kind}`)
            : t('meInfo.kindLeft', {
                kind: t(`contract.${contract.kind}`),
                n: f.number(left),
                count: left,
              })}
        </Chip>
        <span className="text-sm text-text-2">
          {end
            ? t('person.range', { from: f.date(start), to: f.date(end) })
            : t('person.from', { from: f.date(start) })}
        </span>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="ms-auto inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-primary-text"
          >
            <Icon name="document" size={16} />
            {t('meInfo.contractFile')}
          </a>
        )}
      </div>
      {through !== null && <ProgressBar value={through} size="sm" label={t('meInfo.through')} />}
    </section>
  );
}

/** «کار» and «شخصی», and the way to ask HR to correct them. */
function Details({ work, info }: { work: OverviewWork; info: MyInfo }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [asking, setAsking] = useState(false);
  const latin = (value: string | null | undefined) =>
    value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '';
  const personal = info.personal;
  const emergency = personal
    ? [personal.emergency_name, personal.emergency_relation].filter(Boolean).join(' · ')
    : '';
  return (
    <SectionCard id="me-details" title={t('meInfo.work')}>
      <Facts
        label={t('meInfo.work')}
        rows={[
          [t('form.position'), work.position?.name ?? ''],
          [
            t('summary.team'),
            work.teams.length > 0 ? f.list(work.teams.map((team) => t(`team.${team}`))) : '',
          ],
          [t('summary.manager'), work.manager?.name ?? ''],
          [t('person.entryDate'), work.entry_date ? f.date(dayOf(work.entry_date)) : ''],
          [t('person.personnelCode'), latin(work.personnel_code)],
          [
            t('person.devices'),
            work.devices.length > 0 ? f.list(work.devices.map((num) => f.number(num))) : '',
          ],
        ]}
      />
      <h3 className="m-0 px-5 pt-1 pb-3 text-[15px] font-bold lg:px-8">{t('meInfo.personal')}</h3>
      <Facts
        label={t('meInfo.personal')}
        rows={[
          [t('info.full_name'), info.name],
          [t('info.birth_date'), info.birth_date ? f.date(dayOf(info.birth_date)) : ''],
          [
            t('file.iban'),
            personal?.iban_end ? (
              <bdi dir="ltr">{`IR•• •••• •••• ${f.digits(personal.iban_end)}`}</bdi>
            ) : (
              ''
            ),
          ],
          [t('file.emergency'), emergency],
        ]}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-1 pb-5 text-sm text-text-2 shadow-[inset_0_1px_0_var(--hair)] lg:px-8">
        <span className="pt-4">
          {info.correction_open ? t('meInfo.correctionOpen') : t('meInfo.wrong')}
        </span>
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="min-h-tap pt-4 font-semibold text-primary-text"
        >
          {info.correction_open ? t('meInfo.addToCorrection') : t('meInfo.askCorrection')}
        </button>
      </div>
      {asking && <CorrectionDialog onClose={() => setAsking(false)} />}
    </SectionCard>
  );
}

function CorrectionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('hr');
  const send = useCorrection();
  const [text, setText] = useState('');
  const submit = () =>
    send.mutate(text.trim(), {
      onSuccess: () => {
        toast.success(t('meInfo.correctionSent'));
        onClose();
      },
      onError: () => toast.error(t('error')),
    });
  return (
    <Dialog
      open
      guard={text.trim() !== ''}
      onClose={onClose}
      title={t('meInfo.askCorrection')}
      subtitle={t('meInfo.correctionHint')}
      closeLabel={t('me.cancel')}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button disabled={!text.trim() || send.isPending} onClick={submit}>
            {t('meInfo.send')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('me.cancel')}
          </Button>
        </div>
      }
    >
      <TextAreaField
        label={t('meInfo.whatToFix')}
        placeholder={t('meInfo.whatToFixPlaceholder')}
        rows={4}
        maxLength={1000}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </Dialog>
  );
}

/** «راه‌های تماس داخلی». */
function Contacts({ work, info }: { work: OverviewWork; info: MyInfo }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const latin = (value: string | number | null | undefined): ReactNode =>
    value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '';
  return (
    <SectionCard id="me-contacts" title={t('meInfo.contacts')} size="md">
      <Facts
        label={t('meInfo.contacts')}
        rows={[
          [t('info.office_extension'), latin(work.office_extension)],
          [t('info.mobile_extension'), latin(work.mobile_extension)],
          [t('info.work_email'), latin(work.work_email)],
          [t('info.internal_email'), latin(info.internal_email)],
        ]}
      />
    </SectionCard>
  );
}

/** «مدارک من»: the documents every file keeps; a missing one I can upload myself. */
function Documents({ info }: { info: MyInfo }) {
  const { t } = useTranslation('hr');
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pick = (name: string) => {
    setSlot(name);
    input.current?.click();
  };
  const send = async (file: File | undefined) => {
    if (!file || !slot) return;
    const body = new FormData();
    body.append('kept', slot);
    body.append('file', file);
    setSending(true);
    try {
      const saved = await uploadFile<MyInfo>(`${HR_API}/me/documents/`, body, file, {
        done: t('meInfo.uploaded'),
      });
      client.setQueryData(myInfoQuery.queryKey, saved);
    } catch {
      // The upload toast already says what went wrong.
    } finally {
      setSending(false);
      setSlot(null);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <SectionCard id="me-documents" title={t('meInfo.documents')} size="md">
      <input
        ref={input}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void send(event.target.files?.[0])}
      />
      <ul className="m-0 flex list-none flex-col p-0 pb-3">
        {info.documents.map((document) => {
          const href = document.url ? safeHref(document.url) : null;
          return (
            <li
              key={document.name}
              className="flex min-h-12 items-center gap-3 px-5 py-1.5 shadow-[inset_0_1px_0_var(--hair)] first:shadow-none lg:px-8"
            >
              <span
                className={`grid size-7 flex-none place-items-center rounded-full ${
                  document.uploaded ? 'bg-good-tint text-good' : 'bg-track text-text-2'
                }`}
              >
                <Icon name={document.uploaded ? 'check' : 'upload'} size={15} />
              </span>
              <span className="flex-1 text-[15px]">
                {document.name}
                <span className="sr-only">
                  {` · ${document.uploaded ? t('file.uploaded') : t('meInfo.missing')}`}
                </span>
              </span>
              {document.uploaded ? (
                href && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-primary-text"
                    aria-label={t('meInfo.open', { name: document.name })}
                  >
                    {t('meInfo.see')}
                  </a>
                )
              ) : (
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => pick(document.name)}
                  className="min-h-tap text-sm font-semibold text-primary-text disabled:text-text-2"
                  aria-label={t('meInfo.uploadOne', { name: document.name })}
                >
                  {sending && slot === document.name ? t('meInfo.sending') : t('file.upload')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
