import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  TASK_AUDIENCES,
  TASK_PENALTIES,
  systemTasksExportHref,
  systemTasksQuery,
  type TaskAudience,
  type TaskPenalty,
  type TaskRule,
} from './api';
import { SystemTaskDialog } from './components/SystemTaskDialog';
import { PENALTY_TONE } from './format';

/**
 * Every task the site makes on its own (read-only): the staff tasks and the applicant's to-dos, by
 * panel, each with its trigger, deadline and penalty; search, panel and penalty filters; a row opens
 * the full rule (conditions, settings, the code that makes it). The Excel link downloads them all.
 */
export default function SystemTasksPage() {
  const { t } = useTranslation('messages');
  const f = useFormat();
  const { data } = useSuspenseQuery(systemTasksQuery);
  const [audience, setAudience] = useState<TaskAudience>('staff');
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState('');
  const [penalty, setPenalty] = useState<TaskPenalty | ''>('');
  const [open, setOpen] = useState<string | null>(null);

  const words = search.trim().toLowerCase();
  const matches = (rule: TaskRule) =>
    (!panel || rule.panel === panel) &&
    (!penalty || rule.penalty === penalty) &&
    (!words ||
      [rule.id, rule.title, rule.area, rule.trigger, rule.assignee, rule.deadline, rule.text]
        .join(' ')
        .toLowerCase()
        .includes(words));
  const shown = data[audience].filter(matches);
  const panels = data.panels.filter((option) =>
    data[audience].some((rule) => rule.panel === option.id),
  );
  const opened = [...data.staff, ...data.applicant].find((rule) => rule.id === open);
  const links = data.pay_links;

  return (
    <PageStack>
      <PageHeader title={t('tasks.title')} subtitle={t('tasks.subtitle')} />
      <FilterTabs
        label={t('tasks.audience')}
        value={audience}
        onChange={(value) => {
          setAudience(value);
          setPanel('');
        }}
        options={TASK_AUDIENCES.map((value) => ({
          value,
          label: t(`tasks.audiences.${value}`),
          count: f.number(data[value].length),
        }))}
      />
      <Card aria-label={t('tasks.label')}>
        <div className="flex flex-wrap items-end gap-3 px-5 pt-5 lg:px-8">
          <SearchField
            label={t('tasks.search')}
            placeholder={t('tasks.searchPlaceholder')}
            value={search}
            onChange={setSearch}
          />
          {panels.length > 1 && (
            <SelectField<string>
              inline
              label={t('tasks.panel')}
              value={panel}
              onChange={setPanel}
              options={[
                { value: '', label: t('tasks.allPanels') },
                ...panels.map((option) => ({ value: option.id, label: option.label })),
              ]}
            />
          )}
          <SelectField<TaskPenalty | ''>
            inline
            label={t('tasks.penalty')}
            value={penalty}
            onChange={setPenalty}
            options={[
              { value: '', label: t('tasks.allPenalties') },
              ...TASK_PENALTIES.map((value) => ({ value, label: t(`tasks.penalties.${value}`) })),
            ]}
          />
          <a
            href={systemTasksExportHref}
            download
            className={buttonClass('outline')}
            title={t('tasks.exportHint')}
          >
            <Icon name="download" size={18} />
            {t('tasks.export')}
          </a>
          <span className="ms-auto text-sm text-text-2">
            {t('tasks.count', { n: f.number(shown.length) })}
          </span>
        </div>
        <p className="m-0 px-5 pt-3 text-[13px] leading-6 text-text-2 lg:px-8">
          {links.wired
            ? t('tasks.paid', { n: f.number(links.rules.length + links.score_rules) })
            : t('tasks.notPaid')}{' '}
          <span dir="ltr">
            {t('tasks.version', { version: data.version, revision: data.revision || '—' })}
          </span>
        </p>
        {shown.length === 0 ? (
          <EmptyState variant="padded">{t('tasks.empty')}</EmptyState>
        ) : (
          data.panels.map((option) => {
            const rows = shown.filter((rule) => rule.panel === option.id);
            if (rows.length === 0) return null;
            return (
              <section key={option.id} aria-labelledby={`panel-${option.id}`} className="pt-4">
                <h2
                  id={`panel-${option.id}`}
                  className="m-0 px-5 pb-1 text-[13px] font-bold text-text-2 lg:px-8"
                >
                  {option.label}
                </h2>
                <ul className="m-0 list-none p-0">
                  {rows.map((rule) => (
                    <li key={rule.id}>
                      <RuleRow rule={rule} onOpen={() => setOpen(rule.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
        <div className="h-3" />
      </Card>
      {opened && <SystemTaskDialog rule={opened} onClose={() => setOpen(null)} />}
    </PageStack>
  );
}

function RuleRow({ rule, onOpen }: { rule: TaskRule; onOpen: () => void }) {
  const { t } = useTranslation('messages');
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('tasks.open', { title: rule.title })}
      className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 text-start shadow-[inset_0_1px_0_var(--hair)] hover:bg-canvas lg:px-8"
    >
      <span className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{rule.title}</span>
        <span className="line-clamp-2 text-[13px] leading-6 text-text-2">{rule.trigger}</span>
        <span className="line-clamp-2 text-[13px] leading-6 text-text-2">
          {t('tasks.deadlineShort', { deadline: rule.deadline })}
        </span>
      </span>
      <span className="flex flex-[0_1_240px] flex-wrap items-center gap-1.5">
        <Chip tone={PENALTY_TONE[rule.penalty]} dot small>
          {t('tasks.penaltyChip', { penalty: t(`tasks.penalties.${rule.penalty}`) })}
        </Chip>
        <Chip tone="neutral" small>
          {rule.kind_label}
        </Chip>
        {rule.activation && (
          <Chip tone="info" small>
            {t('tasks.conditional')}
          </Chip>
        )}
      </span>
      <Icon name="chevronEnd" size={18} className="text-text-3" />
    </button>
  );
}
