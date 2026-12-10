import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import { CaseHero } from '@/components/applicant/CaseHero';

/**
 * The free review on the plum card: send your documents, an advisor calls. The ring says how many
 * are in; the way is upload, the advisor's review, the call. The upload itself is in the list under
 * it (the next document's row has the main button).
 */
export function DocsHero({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const count = t('newUser.have.count', { n: f.number(done), total: f.number(total) });
  return (
    <CaseHero
      id="docs-hero-title"
      tone="plum"
      badge={t('newUser.hero.badge')}
      title={t('newUser.hero.title')}
      text={t('newUser.hero.text')}
      ring={{ done, total, label: count }}
      route={t('newUser.hero.route')}
      steps={[
        { key: 'upload', icon: 'upload', label: t('newUser.hero.stop.upload'), hint: count },
        {
          key: 'review',
          icon: 'fileCheck',
          label: t('newUser.hero.stop.review'),
          hint: t('newUser.hero.hint.review'),
        },
        {
          key: 'call',
          icon: 'phone',
          label: t('newUser.hero.stop.call'),
          hint: t('newUser.hero.hint.call'),
        },
      ]}
    />
  );
}
