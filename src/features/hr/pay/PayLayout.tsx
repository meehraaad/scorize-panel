import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionNav } from '@/components/ui/SectionNav';
import { hrPath, payListPath } from '../paths';

const SettingsDialog = lazy(() => import('./SettingsDialog'));

const SECTIONS = [
  { id: 'plans', to: 'plans', end: false },
  { id: 'rules', to: 'rules', end: true },
  { id: 'writers', to: 'writers', end: true },
] as const;

/**
 * Pay's rules, opened from the staff list (its «قاعده‌ها و KPI»; the month's pay is that list's pay
 * columns, and `/hr/pay` redirects there). «قاعده‌ها»: each group's rule in a
 * sentence. «پاداش و تنبیه»: the rules that turn scores and KPIs into money on the slip.
 * «نویسنده‌ها»: what a writer earns per delivered order (finance pays it). Insurance, tax and the
 * objection days sit behind the gear; the rarer detailed pages (`results`, `kpis`) are linked from
 * there.
 */
export default function PayLayout() {
  const { t } = useTranslation('hr');
  const [settings, setSettings] = useState(false);
  return (
    <PageStack>
      <Link
        to={payListPath}
        className="flex min-h-11 items-center gap-1 self-start text-[14px] font-semibold text-primary-text"
      >
        <Icon name="chevronStart" size={18} />
        {t('pay.backToList')}
      </Link>
      <PageHeader
        title={t('pay.title')}
        subtitle={t('pay.subtitle')}
        actions={
          <IconButton
            icon="settings"
            aria-label={t('pay.settings.title')}
            className="bg-surface shadow-panel"
            onClick={() => setSettings(true)}
          />
        }
      />
      <SectionNav
        label={t('pay.nav')}
        sections={SECTIONS.map((section) => ({
          id: section.id,
          to: hrPath(['pay', section.to].filter(Boolean).join('/')),
          label: t(`pay.section.${section.id}`),
          end: section.end,
        }))}
      />
      <Outlet />
      {settings && (
        <Suspense fallback={null}>
          <SettingsDialog onClose={() => setSettings(false)} />
        </Suspense>
      )}
    </PageStack>
  );
}
