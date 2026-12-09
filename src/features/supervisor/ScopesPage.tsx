import { useSuspenseQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { scopesQuery, useScopesFromCountries, type ScopesData } from './api';
import { teamLabel } from './contracts/load';
import { casePath } from './paths';
import { DomainDetail } from './scopes/DomainDetail';
import { DomainMap } from './scopes/DomainMap';
import { cellOf, domainName, mapCountries, sameCell, type DomainCell } from './scopes/domains';

/**
 * «سرپرست‌ها و دامنه‌ها» (SVC5), for managers: who sees which kind of service in which country,
 * who leads each domain, and, until Django applies the domains, where they and today's rule
 * disagree (the list must be empty before they are switched on). Domain leads apply at once.
 */
export default function ScopesPage() {
  const { t } = useTranslation('supervisor');
  const { data } = useSuspenseQuery(scopesQuery);
  const [picked, setPicked] = useState<DomainCell>(() => firstCell(data));
  const detail = useRef<HTMLElement>(null);

  return (
    <PageStack>
      <PageHeader title={t('scopes.title')} subtitle={t('scopes.subtitle')} />
      <Status data={data} />
      <div className="flex flex-wrap items-start gap-4 lg:gap-5">
        <DomainMap data={data} picked={picked} onPick={setPicked} />
        <DomainDetail
          key={`${String(picked.kind)}-${String(picked.country)}`}
          ref={detail}
          data={data}
          cell={picked}
        />
      </div>
      <People
        data={data}
        picked={picked}
        onPick={(cell) => {
          setPicked(cell);
          detail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }}
      />
    </PageStack>
  );
}

/** The board opens on the first country's first kind (or «همه‌ی خدمت‌ها در همه‌ی کشورها»). */
function firstCell(data: ScopesData): DomainCell {
  const country = mapCountries(data)[0] ?? null;
  const kind = data.kinds.find((one) => country === null || one.needs_country)?.key ?? null;
  return { kind, country };
}

/** The dark band: whether access follows the domains, the differences as a toggle, «ساختن از کشورها». */
function Status({ data }: { data: ScopesData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const fromCountries = useScopesFromCountries();
  const [open, setOpen] = useState(false);
  const { count, results } = data.differences;
  return (
    <section
      aria-labelledby="scope-status"
      className="flex flex-col gap-3 rounded-card-sm bg-hero p-4 text-on-hero lg:rounded-card lg:px-6"
    >
      <div className="flex flex-wrap items-center gap-3.5">
        <span
          aria-hidden="true"
          className={`size-2.5 flex-none rounded-full ${data.applied ? 'bg-good' : 'bg-[var(--luxe-gold)] shadow-[0_0_0_4px_rgb(240_185_78/0.2)]'}`}
        />
        <div className="min-w-0 flex-[1_1_320px]">
          <h2 id="scope-status" className="m-0 text-base font-bold">
            {t(data.applied ? 'scopes.status.on' : 'scopes.status.off')}
          </h2>
          <p className="m-0 text-small text-on-hero-2">
            {t(data.applied ? 'scopes.status.onText' : 'scopes.status.offText')}
          </p>
        </div>
        {count > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="scope-differences"
            className="min-h-11 rounded-xl bg-[var(--luxe-gold)] px-4 text-sm font-bold text-[var(--on-luxe-gold)] hover:bg-[var(--luxe-gold-light)]"
            onClick={() => setOpen((now) => !now)}
          >
            {open
              ? t('scopes.differences.close')
              : t('scopes.differences.toggle', { n: f.number(count) })}
          </button>
        ) : (
          <span className="text-small font-semibold text-on-hero-2">
            {t('scopes.differences.none')}
          </span>
        )}
        <button
          type="button"
          className="min-h-11 rounded-xl bg-hero-raised px-4 text-sm font-semibold text-on-hero shadow-[inset_0_0_0_1px_var(--hero-line)] disabled:opacity-60"
          title={t('scopes.fromCountries.hint')}
          disabled={fromCountries.isPending}
          onClick={() =>
            fromCountries.mutate(undefined, {
              onSuccess: ({ made }) =>
                toast.success(t('scopes.fromCountries.done', { n: f.number(made) })),
              onError: () => toast.error(t('saveError')),
            })
          }
        >
          {t('scopes.fromCountries.button')}
        </button>
      </div>
      {open && (
        <div id="scope-differences" className="flex flex-col gap-1.5">
          <ul
            aria-label={t('scopes.differences.list')}
            className="m-0 flex list-none flex-col gap-1.5 p-0"
          >
            {results.map((row) => (
              <li
                key={`${String(row.staff)}-${String(row.case)}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-hero-raised px-3.5 py-2"
              >
                <span className="font-semibold">{row.staff_name}</span>
                <Link
                  to={casePath(row.case)}
                  className="inline-flex min-h-9 items-center text-small text-on-hero-2 underline-offset-2 hover:underline"
                >
                  {row.case_name}
                </Link>
                <span
                  className={`ms-auto rounded-full px-2.5 py-0.5 text-label font-bold ${
                    row.side === 'old_only'
                      ? 'bg-danger-tint text-danger'
                      : 'bg-good-tint text-good'
                  }`}
                >
                  {t(`scopes.differences.${row.side}`)}
                </span>
              </li>
            ))}
          </ul>
          {count > results.length && (
            <span className="text-label text-on-hero-2">
              {t('scopes.differences.more', {
                shown: f.number(results.length),
                n: f.number(count),
              })}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** «هر نفر و دامنه‌هایش»: everyone, their team, and their domains as chips that open the domain. */
function People({
  data,
  picked,
  onPick,
}: {
  data: ScopesData;
  picked: DomainCell;
  onPick: (cell: DomainCell) => void;
}) {
  const { t } = useTranslation('supervisor');
  return (
    <Card aria-labelledby="scope-people" className="flex flex-col p-4 lg:px-6">
      <h2 id="scope-people" className="m-0 mb-1.5 text-base font-bold">
        {t('scopes.people.title')}
      </h2>
      <ul className="m-0 list-none p-0">
        {data.people.map((person) => {
          const mine = data.scopes.filter((scope) => scope.staff === person.id);
          return (
            <li
              key={person.id}
              className="flex flex-wrap items-center gap-2.5 py-2.5 shadow-[inset_0_1px_0_var(--hair)]"
            >
              <Avatar name={person.name} size="sm" />
              <span className="flex w-[170px] min-w-0 flex-col">
                <span className="font-semibold">{person.name}</span>
                <span className="text-label text-text-2">{teamLabel(t, person.team)}</span>
              </span>
              <span className="flex min-w-0 flex-[1_1_300px] flex-wrap gap-1.5">
                {mine.length === 0 ? (
                  <span className="text-label text-text-2">{t('scopes.people.none')}</span>
                ) : (
                  mine.map((scope) => {
                    const cell = cellOf(scope);
                    const label = domainName(t, data, cell);
                    return (
                      <button
                        key={scope.id}
                        type="button"
                        aria-pressed={sameCell(cell, picked)}
                        onClick={() => onPick(cell)}
                        className={`inline-flex min-h-9 items-center rounded-full px-3 text-label font-semibold aria-pressed:shadow-[inset_0_0_0_1.5px_var(--primary)] ${
                          scope.leads
                            ? 'bg-warn-tint text-warn shadow-[inset_0_0_0_1px_var(--luxe-gold)]'
                            : 'bg-canvas text-text'
                        }`}
                      >
                        {scope.leads ? `★ ${label}` : label}
                      </button>
                    );
                  })
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
