import { useTranslation } from 'react-i18next';
import { GuestActionBar } from '@/components/applicant/guest/GuestActionBar';
import { GOLD, GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { useHeroBackdrop } from '@/components/applicant/guest/useHeroBackdrop';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { SampleCards } from './SampleCards';

/** What every request goes through, in order: the last step, the answer, in gold. */
const STEPS = ['pick', 'approve', 'send', 'result'] as const;

/** What the panel holds, besides the requests. */
const PANEL = [
  { key: 'status', icon: 'list' },
  { key: 'deadlines', icon: 'clock' },
  { key: 'documents', icon: 'document' },
  { key: 'chat', icon: 'chat' },
  { key: 'payments', icon: 'card' },
  { key: 'alerts', icon: 'bell' },
] as const satisfies readonly { key: string; icon: IconName }[];

/**
 * "Requests & results" without a contract, for someone who knows nothing yet (mockup «درخواست‌ها»
 * on the canvas «صفحهٔ قرارداد برای کاربر سرد»): the panel is the one place where the whole case
 * happens. First the feeling (a sample of the panel, fanned request cards, on the home's gradient
 * from the top of the screen on phones), then how a request moves and what else the panel holds,
 * then the promise, and the one action always on screen: upload the documents or ask for a call.
 */
export function GuestApplications({ access }: { access: ApplicantAccess }) {
  const { t, i18n } = useTranslation('applications');
  const { ref: hero, over, style: heroStyle } = useHeroBackdrop<HTMLElement>();
  const number = (n: number) => n.toLocaleString(i18n.language, { minimumIntegerDigits: 2 });

  return (
    <div data-guest-hero className="flex flex-col pb-24 lg:pb-28">
      {/* I. The feeling: everything, in one window */}
      <section
        ref={hero}
        aria-labelledby="apps-cold-title"
        data-stories-over={over || undefined}
        data-mobile-chrome={over ? '--guest-hero-top' : undefined}
        style={heroStyle}
        className="relative text-on-hero"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 bg-[radial-gradient(60%_40%_at_50%_78%,rgb(233_150_190/0.35),transparent_70%),radial-gradient(70%_55%_at_6%_90%,rgb(222_178_102/0.22),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_45%,#7d1458_100%)] max-lg:top-(--hero-top) max-lg:left-1/2 max-lg:w-screen max-lg:-translate-x-1/2 lg:inset-x-0 lg:top-0 lg:rounded-[32px] lg:bg-[radial-gradient(40%_60%_at_22%_85%,rgb(233_150_190/0.32),transparent_70%),radial-gradient(50%_60%_at_95%_100%,rgb(222_178_102/0.18),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_50%,#7d1458_100%)]"
        />
        <div className="relative flex flex-col items-center pb-12 lg:min-h-[440px] lg:flex-row lg:gap-10 lg:px-14 lg:pb-0">
          <div className="flex flex-col items-center gap-1.5 pt-7 pb-2 text-center lg:flex-1 lg:items-start lg:gap-3.5 lg:py-16 lg:text-start">
            <span className="flex items-center gap-3 text-xs font-medium text-[#e9c98f] lg:text-[13px]">
              <span aria-hidden="true" className="w-7 border-t border-[#e9c98f] max-lg:hidden" />
              {t('guest.cold.eyebrow')}
            </span>
            <h2 id="apps-cold-title" className="m-0 flex flex-col font-display">
              <span className="text-[28px] leading-[1.55] font-light lg:text-[46px] lg:leading-[1.5]">
                {t('guest.cold.title1')}
              </span>
              <span className="text-[21px] leading-[1.7] font-bold lg:text-[34px]">
                {t('guest.cold.title2')}
              </span>
            </h2>
            <p className="m-0 max-w-[440px] text-base leading-loose font-light text-white/75 max-lg:hidden">
              {t('guest.cold.line')}
            </p>
          </div>
          <SampleCards />
        </div>
      </section>

      {/* II. Information: on phones a sheet over the gradient's foot */}
      <div className="relative flex flex-col gap-[26px] bg-canvas pt-6 max-lg:-mx-4 max-lg:-mt-[26px] max-lg:rounded-t-[26px] max-lg:px-[22px] lg:gap-[60px] lg:pt-11">
        <p className="m-0 text-center text-[13px] leading-[1.9] font-light text-text-2 lg:hidden">
          {t('guest.cold.line')}
        </p>

        <section aria-labelledby="apps-cold-steps" className="flex flex-col gap-1.5 lg:gap-[26px]">
          <GuestHeading id="apps-cold-steps" number={number(1)}>
            {t('guest.cold.steps.title')}
          </GuestHeading>
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute border-[#dccdd5] max-lg:inset-y-[18px] max-lg:start-[5px] max-lg:border-s lg:start-0 lg:end-1/4 lg:top-1.5 lg:border-t dark:border-hair"
            />
            <ol className="relative m-0 list-none p-0 lg:grid lg:grid-cols-4 lg:gap-7">
              {STEPS.map((step, at) => (
                <li key={step} className="flex gap-3.5 py-2.5 lg:flex-col lg:py-0">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 size-[11px] flex-none rounded-full lg:mt-0 lg:size-[13px] ${
                      at === STEPS.length - 1
                        ? 'bg-[#c9a46a] shadow-[0_0_0_5px_rgb(201_164_106/0.18)] lg:shadow-[0_0_0_6px_rgb(201_164_106/0.18)]'
                        : 'border border-primary bg-canvas'
                    }`}
                  />
                  <span className="flex flex-col gap-px lg:gap-1">
                    <span className="text-sm font-semibold lg:text-[17px]">
                      {t(`guest.cold.steps.${step}.name`)}
                    </span>
                    <span className="text-xs leading-[1.7] font-light text-text-2 lg:text-[13px] lg:leading-[1.9]">
                      {t(`guest.cold.steps.${step}.text`)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="apps-cold-panel" className="flex flex-col gap-2 lg:gap-[22px]">
          <GuestHeading id="apps-cold-panel" number={number(2)}>
            {t('guest.cold.panel.title')}
          </GuestHeading>
          <ul className="m-0 grid list-none grid-cols-2 border-y border-hair p-0 lg:grid-cols-3">
            {PANEL.map(({ key, icon }, at) => (
              <li
                key={key}
                className={`flex flex-col gap-0.5 py-3.5 max-lg:odd:border-e max-lg:odd:border-hair max-lg:odd:pe-3.5 max-lg:even:ps-3.5 lg:gap-1 lg:p-7 ${
                  at > 1 ? 'max-lg:border-t max-lg:border-hair' : ''
                } ${at % 3 ? 'lg:border-s lg:border-hair' : ''} ${at > 2 ? 'lg:border-t lg:border-hair' : ''}`}
              >
                <span aria-hidden="true" className="text-primary-text/75">
                  <Icon name={icon} size={18} className="lg:size-[26px]" />
                </span>
                <span className="text-[13px] leading-[1.6] font-semibold lg:mt-2 lg:text-[17px]">
                  {t(`guest.cold.panel.${key}.name`)}
                </span>
                <span className="text-[11px] leading-[1.6] font-light text-text-2 lg:text-[13px]">
                  {t(`guest.cold.panel.${key}.line`)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col items-center gap-2 px-2 pt-1 text-center lg:gap-2.5">
          <span aria-hidden="true" className={GOLD}>
            <Icon name="shield" size={34} className="lg:size-11" />
          </span>
          <p className="m-0 font-display text-base leading-[1.9] font-light text-text lg:text-[26px] lg:leading-[1.8]">
            {t('guest.cold.promise1')}
            <br className="lg:hidden" />{' '}
            <b className="font-bold text-primary-text">{t('guest.cold.promise2')}</b>
          </p>
          <span className="text-xs font-light text-text-2 lg:text-sm">
            {t('guest.cold.promiseLine')}
          </span>
        </section>
      </div>

      {/* III. The action: always on screen */}
      <GuestActionBar access={access} page="applications" />
    </div>
  );
}
