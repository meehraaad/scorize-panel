import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import type { CodeRef, TaskRule } from '../api';
import { PENALTY_TONE } from '../format';

/**
 * One automatic task rule in full: when and for whom, its deadline, its penalty. `dev`: also its id,
 * the settings its deadline reads, how it is kept from repeating, notes and the code that makes it.
 */
export function SystemTaskDialog({
  rule,
  dev,
  onClose,
}: {
  rule: TaskRule;
  dev: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('messages');
  return (
    <Dialog
      open
      onClose={onClose}
      title={rule.title}
      subtitle={`${rule.panel_label} · ${rule.area}`}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone={PENALTY_TONE[rule.penalty]} dot small>
            {t('tasks.penaltyChip', { penalty: t(`tasks.penalties.${rule.penalty}`) })}
          </Chip>
          <Chip tone="neutral" small>
            {rule.kind_label}
          </Chip>
          {dev && (
            <code dir="ltr" className="text-[13px] text-text-2">
              {rule.id}
            </code>
          )}
        </div>
        <dl className="m-0 grid grid-cols-1 gap-y-4 text-[15px] leading-7">
          <Field label={t('tasks.detail.trigger')}>{rule.trigger}</Field>
          {rule.schedule && (
            <Field label={t('tasks.detail.schedule')}>
              {rule.schedule}
              {dev && (
                <code dir="ltr" className="block text-start text-[13px] break-all text-text-2">
                  {rule.schedule_entry}
                </code>
              )}
            </Field>
          )}
          <Field label={t('tasks.detail.prerequisites')}>{rule.prerequisites}</Field>
          <Field label={t('tasks.detail.assignee')}>{rule.assignee}</Field>
          <Field label={t('tasks.detail.deadline')}>
            {rule.deadline}
            {dev && rule.deadline_settings.length > 0 && (
              <ul className="m-0 mt-1 list-none p-0">
                {rule.deadline_settings.map((setting) => (
                  <li key={setting.name} className="text-[13px] text-text-2">
                    <code dir="ltr" className="break-all">
                      {setting.name}
                    </code>
                    {': '}
                    {setting.value}
                  </li>
                ))}
              </ul>
            )}
          </Field>
          <Field label={t('tasks.detail.penalty')}>{rule.penalty_note}</Field>
          {rule.text && <Field label={t('tasks.detail.text')}>{rule.text}</Field>}
          {dev && (
            <>
              {rule.activation && (
                <Field label={t('tasks.detail.activation')}>{rule.activation}</Field>
              )}
              {rule.dedupe && <Field label={t('tasks.detail.dedupe')}>{rule.dedupe}</Field>}
              {rule.notes && <Field label={t('tasks.detail.notes')}>{rule.notes}</Field>}
              <Field label={t('tasks.detail.sources')}>
                <Refs refs={rule.sources} />
              </Field>
              {rule.callers.length > 0 && (
                <Field label={t('tasks.detail.callers')}>
                  <Refs refs={rule.callers} />
                </Field>
              )}
            </>
          )}
          <Field label={t('tasks.detail.review')}>{rule.review}</Field>
        </dl>
      </div>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-semibold text-text-2">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

function Refs({ refs }: { refs: CodeRef[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {refs.map((ref) => (
        <li key={ref.name} dir="ltr" className="text-start">
          <code className="text-[13px] break-all">{ref.ref}</code>{' '}
          <code className="text-[13px] break-all text-text-2">{ref.name}</code>
        </li>
      ))}
    </ul>
  );
}
