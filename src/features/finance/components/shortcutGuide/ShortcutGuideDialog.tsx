import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { shortcutHref, shortcutReadyQuery } from '../../api';
import { GUIDE_IMAGES, GUIDE_STEPS, type GuideStepId } from './steps';

/**
 * «راهنمای اتصال آیفون» (canvas «راهنمای میانبر آیفون», layout A): one step at a time, its
 * picture, a progress bar, back and next. Step 1 downloads the signed Shortcut (or says it isn't
 * signed yet); opened from a pairing code, step 3 shows that code to copy. A step with no picture
 * yet (`./images/<id>.webp`, PROMPTS.md) shows a phone frame with its icon.
 */
export default function ShortcutGuideDialog({
  onClose,
  start = 'install',
  code = null,
}: {
  onClose: () => void;
  start?: GuideStepId;
  /** The pairing code the guide was opened from, shown on its step. */
  code?: string | null;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      GUIDE_STEPS.findIndex((step) => step.id === start),
    ),
  );
  const step = GUIDE_STEPS[index] ?? GUIDE_STEPS[0];
  const last = index === GUIDE_STEPS.length - 1;
  const image = GUIDE_IMAGES[step.id];

  return (
    <Dialog
      open
      size="center"
      onClose={onClose}
      title={t('devices.guide.title')}
      subtitle={t('devices.guide.stepOf', {
        n: f.number(index + 1),
        total: f.number(GUIDE_STEPS.length),
      })}
      closeLabel={t('devices.close')}
      footer={
        <div className="flex w-full gap-2 lg:justify-between">
          <Button
            variant="quiet"
            shape="rounded"
            className="flex-1 bg-canvas lg:flex-none lg:bg-transparent"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            {t('devices.guide.back')}
          </Button>
          <Button
            shape="rounded"
            className="flex-1 lg:flex-none lg:px-7"
            onClick={() => (last ? onClose() : setIndex(index + 1))}
          >
            {last ? t('devices.guide.finish') : t('devices.guide.next')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div aria-hidden="true" className="flex gap-1.5">
          {GUIDE_STEPS.map((item, at) => (
            <span
              key={item.id}
              className={`h-1 flex-1 rounded-full ${at <= index ? 'bg-primary' : 'bg-track'}`}
            />
          ))}
        </div>

        <figure className="m-0 flex h-[268px] items-center justify-center overflow-hidden rounded-[22px] bg-tint lg:h-[286px]">
          {image ? (
            <img
              src={image}
              alt={t(`devices.guide.steps.${step.id}.alt`)}
              className="h-full w-full object-contain"
            />
          ) : (
            <Placeholder icon={step.icon} number={f.number(index + 1)} />
          )}
        </figure>

        {/* Announced when the step changes, so a screen reader hears the new step. */}
        <div aria-live="polite" className="flex min-h-[104px] flex-col gap-1.5">
          <h3 className="m-0 font-display text-[19px] font-extrabold">
            {t(`devices.guide.steps.${step.id}.title`)}
          </h3>
          <p className="m-0 text-sm leading-7 text-text-2">
            {t(`devices.guide.steps.${step.id}.body`)}
          </p>
        </div>

        {step.id === 'install' && <Download />}
        {step.id === 'code' && code && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-primary/35 px-4 py-2.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[12px] text-text-2">{t('devices.guide.yourCode')}</span>
              <output
                dir="ltr"
                aria-label={t('devices.code')}
                className="font-display text-[26px] leading-tight font-extrabold tracking-[0.16em] tabular-nums"
              >
                {code.slice(0, 4)} {code.slice(4)}
              </output>
            </div>
            <CopyButton text={code} label={t('devices.copyCode')} />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** The step's picture until its file is added: a phone frame with the step's icon and number. */
function Placeholder({
  icon,
  number,
}: {
  icon: (typeof GUIDE_STEPS)[number]['icon'];
  number: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-[232px] w-[120px] flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-dashed border-primary/35 bg-surface lg:h-[250px] lg:w-[132px]"
    >
      <span className="absolute top-2.5 h-1.5 w-10 rounded-full bg-track" />
      <span className="flex size-14 items-center justify-center rounded-2xl bg-tint text-primary-text">
        <Icon name={icon} size={26} />
      </span>
      <span className="font-display text-[38px] leading-none font-extrabold text-primary/25">
        {number}
      </span>
    </div>
  );
}

/** «دانلود میانبر»: the signed file, or why it isn't there yet. */
function Download() {
  const { t } = useTranslation('finance');
  const ready = useQuery(shortcutReadyQuery);
  if (ready.data === false)
    return (
      <p className="m-0 flex items-start gap-2.5 rounded-2xl bg-warn-tint px-4 py-3 text-[13px] leading-6 text-warn">
        <Icon name="info" size={18} className="mt-0.5 flex-none" />
        {t('devices.guide.notReady')}
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-hair px-3.5 py-3">
      <a
        href={shortcutHref}
        download="scorize-sms.shortcut"
        aria-disabled={ready.isPending || undefined}
        className={buttonClass('primary', 'font-extrabold', 'md', 'rounded')}
      >
        <Icon name="download" size={18} />
        {t('devices.guide.download')}
      </a>
      <span className="min-w-0 flex-[1_1_180px] text-[12px] leading-6 text-text-2">
        {t('devices.guide.downloadHint')}
      </span>
    </div>
  );
}
