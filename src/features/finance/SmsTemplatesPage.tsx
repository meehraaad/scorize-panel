import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFormat } from '@/lib/i18n/useFormat';
import { templatesQuery, type SmsTemplate, type TemplateStatus } from './api';
import { TemplateBuilder } from './components/TemplateBuilder';

const STATUS_TONE: Record<TemplateStatus, ChipTone> = {
  draft: 'warn',
  active: 'good',
  archived: 'neutral',
};

/**
 * «قالب‌های پیام بانک» (canvas board 6): each bank words its deposit SMS its own way, so a manager
 * pastes one sample, marks the amount, the card, the deposit word and the time, tries it on more
 * samples and activates it. No one writes a pattern: Django builds the reader from the marks.
 * Messages no active template reads are refused, and their text is never kept.
 */
export default function SmsTemplatesPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data } = useSuspenseQuery(templatesQuery);
  const [params, setParams] = useSearchParams();
  const open = params.get('template');
  const selected: SmsTemplate | null =
    open === 'new' ? null : (data.find((item) => String(item.id) === open) ?? data[0] ?? null);
  const pick = (value: string) =>
    setParams(
      (current) => {
        current.set('template', value);
        return current;
      },
      { replace: true },
    );

  return (
    <PageStack>
      <PageHeader
        title={t('templates.title')}
        subtitle={t('templates.subtitle')}
        actions={<Button onClick={() => pick('new')}>{t('templates.new')}</Button>}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-7">
        <Card aria-label={t('templates.list')} className="overflow-hidden">
          {data.length === 0 ? (
            <p className="m-0 p-5 text-sm text-text-2">{t('templates.empty')}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {data.map((template) => {
                const current = template.id === selected?.id && open !== 'new';
                return (
                  <li key={template.id} className="border-t border-hair first:border-t-0">
                    <button
                      type="button"
                      aria-pressed={current}
                      onClick={() => pick(String(template.id))}
                      className={`flex min-h-16 w-full items-center gap-3 px-5 py-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                        current ? 'bg-row-highlight' : 'hover:bg-canvas'
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-semibold">{template.name}</span>
                        <span className="text-xs text-text-2">
                          {template.status === 'active'
                            ? t('templates.matched', {
                                n: f.number(template.matched_count),
                                version: f.number(template.version),
                              })
                            : t(`templates.statusNote.${template.status}`, {
                                version: f.number(template.version),
                              })}
                        </span>
                      </span>
                      <Chip tone={STATUS_TONE[template.status]} small>
                        {t(`templates.status.${template.status}`)}
                      </Chip>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <TemplateBuilder
          key={open === 'new' ? 'new' : (selected?.id ?? 'new')}
          template={open === 'new' ? null : selected}
          onSaved={(template) => pick(String(template.id))}
        />
      </div>
    </PageStack>
  );
}
