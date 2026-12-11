import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { useFormat } from '@/lib/i18n/useFormat';
import type { TurkeyCase } from '@/lib/applicant/turkey';
import { CaseHero } from '@/components/applicant/CaseHero';
import { nextTurkeyDoc } from './useTurkeyUpload';

/**
 * Before anything is sent: uploading these documents starts Turkey, on Turkey's red card. The way
 * has three stops (upload, sign by SMS, start); each document uploads from its row in the list.
 * Before the questions (the list depends on the degree) the card's action is to answer them.
 */
export function TurkeyHero({ data }: { data: TurkeyCase }) {
  const { t } = useTranslation('documents');
  const f = useFormat();
  const required = data.documents.filter((doc) => doc.required);
  const sent = required.filter((doc) => doc.status !== 'missing').length;
  const next = nextTurkeyDoc(data.documents);
  const count =
    required.length > 0
      ? t('newUser.turkey.hint.count', { n: f.number(sent), total: f.number(required.length) })
      : undefined;

  return (
    <CaseHero
      id="docs-turkey-title"
      tone="red"
      badge={t('newUser.turkey.badge')}
      title={t('newUser.turkey.title')}
      text={t('newUser.turkey.text')}
      ring={
        count && required.length > 0 ? { done: sent, total: required.length, label: count } : null
      }
      route={t('newUser.turkey.route')}
      steps={[
        { key: 'upload', icon: 'upload', label: t('newUser.turkey.stop.upload'), hint: count },
        {
          key: 'sign',
          icon: 'pen',
          label: t('newUser.turkey.stop.sign'),
          hint: t('newUser.turkey.hint.sign'),
        },
        {
          key: 'start',
          icon: 'check',
          label: t('newUser.turkey.stop.start'),
          hint: t('newUser.turkey.hint.start'),
        },
      ]}
      action={
        next ? (
          <span className="text-[13px] font-bold text-white/85">
            {t('newUser.turkey.next', { name: next.name })}
          </span>
        ) : (
          <Link to="/turkey" className={buttonClass('light', 'self-start')}>
            {t('newUser.turkey.begin')}
          </Link>
        )
      }
    />
  );
}
