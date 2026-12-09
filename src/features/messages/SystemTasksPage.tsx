import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { iconButtonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { Switch } from '@/components/ui/Switch';
import { useFormat } from '@/lib/i18n/useFormat';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  TASK_AUDIENCES,
  TASK_PENALTIES,
  systemTasksExportHref,
  systemTasksQuery,
  type TaskPenalty,
  type TaskRule,
} from './api';
import { SystemTaskDialog } from './components/SystemTaskDialog';
import { PENALTY_TONE } from './format';

const PAGE_SIZE = 15;
const SHOWN = ['all', ...TASK_AUDIENCES] as const;
type Shown = (typeof SHOWN)[number];
/** The technical details (ids, settings, keys, code) are for developers: off unless they turn it on. */
const DEV_KEY = 'scorize.systemTasks.dev';

/**
 * Every task the site makes on its own (read-only): the staff tasks and the applicant's, each list
 * by panel, with its trigger, deadline and penalty; search, audience, panel and penalty filters, a
 * page at a time. A row opens the full rule. «اطلاعات فنی» shows the developers' details here, in
 * the rule and in the Excel file (always every rule, whatever the filters).
 */
export default function SystemTasksPage() {
  const { t } = useTranslation('messages');
  const f = useFormat();
  const { data } = useSuspenseQuery(systemTasksQuery);
  // A phone's switch says only who for («کارکنان»); the list's headings keep the whole name.
  const phone = useMediaQuery(PHONE_QUERY);
  const [audience, setAudience] = useState<Shown>('all');
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState('');
  const [penalty, setPenalty] = useState<TaskPenalty | ''>('');
  const [page, setPage] = useState(1);
  const [dev, setDev] = useState(() => localStorage.getItem(DEV_KEY) === '1');
  const [open, setOpen] = useState<string | null>(null);

  const audiences = audience === 'all' ? TASK_AUDIENCES : [audience];
  const words = search.trim().toLowerCase();
  const matches = (rule: TaskRule) =>
    (!panel || rule.panel === panel) &&
    (!penalty || rule.penalty === penalty) &&
    (!words ||
      [rule.id, rule.title, rule.area, rule.trigger, rule.assignee, rule.deadline, rule.text]
        .join(' ')
        .toLowerCase()
        .includes(words));
  // In the order they are shown: each audience's own list (never merged), by panel.
  const shown = audiences.flatMap((each) =>
    data.panels.flatMap((option) =>
      data[each].filter((rule) => rule.panel === option.id && matches(rule)),
    ),
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const onPage = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const panels = data.panels.filter((option) =>
    audiences.some((each) => data[each].some((rule) => rule.panel === option.id)),
  );
  const opened = [...data.staff, ...data.applicant].find((rule) => rule.id === open);
  const links = data.pay_links;
  const exportLabel = t(dev ? 'tasks.exportDev' : 'tasks.export');

  return (
    <PageStack>
      <PageHeader title={t('tasks.title')} subtitle={t('tasks.subtitle')} />
      <Card aria-label={t('tasks.label')}>
        <div className="flex flex-col gap-3 px-5 pt-5 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <FilterTabs
              look="segmented"
              label={t('tasks.audience')}
              value={audience}
              onChange={(value) => {
                setAudience(value);
                setPanel('');
                setPage(1);
              }}
              options={SHOWN.map((value) => ({
                value,
                label: t(phone ? `tasks.audiencesShort.${value}` : `tasks.audiences.${value}`),
                count: f.number(
                  value === 'all' ? data.staff.length + data.applicant.length : data[value].length,
                ),
              }))}
            />
            <div className="flex items-center gap-3">
              <Switch
                label={t('tasks.dev')}
                checked={dev}
                onChange={(on) => {
                  setDev(on);
                  localStorage.setItem(DEV_KEY, on ? '1' : '0');
                }}
              />
              <a
                href={systemTasksExportHref(dev)}
                download
                aria-label={exportLabel}
                title={exportLabel}
                className={iconButtonClass('outline')}
              >
                <Icon name="download" size={18} />
              </a>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <SearchField
              label={t('tasks.search')}
              placeholder={t('tasks.searchPlaceholder')}
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              className="flex-[1_1_100%] sm:flex-[1_1_260px]"
            />
            {panels.length > 1 && (
              <SelectField<string>
                inline
                label={t('tasks.panel')}
                value={panel}
                onChange={(value) => {
                  setPanel(value);
                  setPage(1);
                }}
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
              onChange={(value) => {
                setPenalty(value);
                setPage(1);
              }}
              options={[
                { value: '', label: t('tasks.allPenalties') },
                ...TASK_PENALTIES.map((value) => ({
                  value,
                  label: t(`tasks.penalties.${value}`),
                })),
              ]}
            />
          </div>
          <p className="m-0 text-[13px] leading-6 text-text-2">
            <span className="font-semibold text-text">
              {t('tasks.count', { n: f.number(shown.length) })}
            </span>
            {' · '}
            {links.wired
              ? t('tasks.paid', { n: f.number(links.rules.length + links.score_rules) })
              : t('tasks.notPaid')}
            {dev && (
              <>
                {' '}
                <span dir="ltr">
                  {t('tasks.version', { version: data.version, revision: data.revision || '—' })}
                </span>
              </>
            )}
          </p>
        </div>
        {shown.length === 0 ? (
          <EmptyState variant="padded">{t('tasks.empty')}</EmptyState>
        ) : (
          audiences.map((each) => {
            const mine = onPage.filter((rule) => rule.audience === each);
            if (mine.length === 0) return null;
            return (
              <section key={each} aria-labelledby={`audience-${each}`} className="pt-4">
                <h2
                  id={`audience-${each}`}
                  className={
                    audiences.length > 1 ? 'm-0 px-5 pb-1 text-[15px] font-bold lg:px-8' : 'sr-only'
                  }
                >
                  {t(`tasks.audiences.${each}`)}
                </h2>
                {data.panels.map((option) => {
                  const rows = mine.filter((rule) => rule.panel === option.id);
                  if (rows.length === 0) return null;
                  const id = `panel-${each}-${option.id}`;
                  return (
                    <section key={option.id} aria-labelledby={id} className="pt-2">
                      <h3
                        id={id}
                        className="m-0 px-5 pb-1 text-[13px] font-bold text-text-2 lg:px-8"
                      >
                        {option.label}
                      </h3>
                      <ul className="m-0 list-none p-0">
                        {rows.map((rule) => (
                          <li key={rule.id}>
                            <RuleRow rule={rule} onOpen={() => setOpen(rule.id)} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </section>
            );
          })
        )}
        {shown.length > 0 && (
          <Pager
            page={current}
            pages={pages}
            onPage={setPage}
            numbered
            status={t('tasks.range', {
              from: f.number((current - 1) * PAGE_SIZE + 1),
              to: f.number((current - 1) * PAGE_SIZE + onPage.length),
              n: f.number(shown.length),
            })}
          />
        )}
      </Card>
      {opened && <SystemTaskDialog rule={opened} dev={dev} onClose={() => setOpen(null)} />}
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
