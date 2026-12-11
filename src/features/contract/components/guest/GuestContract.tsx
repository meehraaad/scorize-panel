import { useTranslation } from 'react-i18next';
import { GuestActionBar } from '@/components/applicant/guest/GuestActionBar';
import { GOLD, GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { useHeroBackdrop } from '@/components/applicant/guest/useHeroBackdrop';
import { FaqList } from '@/components/tickets/FaqList';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { ApplicantAccess } from '@/lib/applicant/access';
import dawnArchMobile from './dawn-arch-mobile.webp';
import dawnArch from './dawn-arch.webp';

/** What Scorize does, one entry per contract: a new contract is one more line here. */
const SERVICES = [
  { key: 'turkey', icon: 'graduation', now: true },
  { key: 'study', icon: 'building', now: false },
  { key: 'startup', icon: 'briefcase', now: false },
  { key: 'nomad', icon: 'laptop', now: false },
] as const satisfies readonly { key: string; icon: IconName; now: boolean }[];

const PLACES = [
  { key: 'tr', code: 'TR' },
  { key: 'de', code: 'DE' },
  { key: 'ca', code: 'CA' },
  { key: 'it', code: 'IT' },
  { key: 'more', code: '+' },
] as const;

const STEPS = ['contract', 'documents', 'apply', 'answer', 'visa', 'flight'] as const;
const FAQ = ['turkey', 'why', 'both', 'price'] as const;

/**
 * "Contract & payment" without a contract, for someone who knows nothing yet (mockup «صفحهٔ قرارداد
 * برای کاربر سرد»): first the feeling (a sunrise through an arch, on the home's gradient from the
 * top of the screen on phones), then what Scorize does, where and how (information, nothing to
 * choose), then one action: upload the documents or ask for a call, always on screen (above the
 * tabs on phones, at the foot of the window on laptops).
 */
export function GuestContract({ access }: { access: ApplicantAccess }) {
  const { t, i18n } = useTranslation('contract');
  const { ref: hero, over, style: heroStyle } = useHeroBackdrop<HTMLElement>();

  const number = (n: number) => n.toLocaleString(i18n.language, { minimumIntegerDigits: 2 });
  return (
    <div data-guest-hero className="flex flex-col pb-24 lg:pb-28">
      {/* I. The feeling */}
      <section
        ref={hero}
        aria-labelledby="contract-cold-title"
        data-stories-over={over || undefined}
        data-mobile-chrome={over ? '--guest-hero-top' : undefined}
        style={heroStyle}
        className="relative text-on-hero"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 bg-[radial-gradient(60%_40%_at_50%_80%,rgb(233_150_190/0.32),transparent_70%),radial-gradient(70%_55%_at_6%_90%,rgb(222_178_102/0.22),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_45%,#7d1458_100%)] max-lg:top-(--hero-top) max-lg:left-1/2 max-lg:w-screen max-lg:-translate-x-1/2 lg:inset-x-0 lg:top-0 lg:rounded-[32px] lg:bg-[radial-gradient(40%_60%_at_22%_85%,rgb(233_150_190/0.32),transparent_70%),radial-gradient(50%_60%_at_95%_100%,rgb(222_178_102/0.18),transparent_70%),linear-gradient(180deg,var(--guest-hero-top)_0%,#4f0b39_50%,#7d1458_100%)]"
        />
        <div className="relative flex flex-col items-center lg:flex-row lg:items-end lg:gap-10 lg:px-14">
          <div className="flex flex-col items-center gap-2 pt-7 text-center lg:flex-1 lg:items-start lg:gap-4 lg:pt-20 lg:pb-24 lg:text-start">
            <span className="flex items-center gap-3 text-xs font-medium text-[#e9c98f] lg:text-[13px]">
              <span aria-hidden="true" className="w-7 border-t border-[#e9c98f] max-lg:hidden" />
              {t('guest.cold.eyebrow')}
            </span>
            <h2 id="contract-cold-title" className="m-0 flex flex-col font-display">
              <span className="text-[30px] leading-[1.5] font-light lg:text-[52px] lg:leading-[1.45]">
                {t('guest.cold.title1')}
              </span>
              <span className="text-[22px] leading-[1.7] font-bold lg:text-[36px]">
                {t('guest.cold.title2')}
              </span>
            </h2>
            <p className="m-0 max-w-[420px] text-base leading-loose font-light text-white/75 max-lg:hidden">
              {t('guest.cold.line')}
            </p>
          </div>
          <picture className="mt-3 -mb-px block w-[220px] max-w-full lg:mt-0 lg:w-[420px] lg:flex-none">
            <source media="(min-width: 64rem)" srcSet={dawnArch} />
            <img
              src={dawnArchMobile}
              alt=""
              width={420}
              height={460}
              className="block h-auto w-full"
            />
          </picture>
        </div>
      </section>

      {/* II. Information: on phones a sheet over the gradient's foot */}
      <div className="relative flex flex-col gap-[26px] bg-canvas pt-6 max-lg:-mx-4 max-lg:-mt-6 max-lg:rounded-t-[26px] max-lg:px-[22px] lg:gap-16 lg:pt-[72px]">
        <p className="m-0 text-center text-[13px] leading-[1.9] font-light text-text-2 lg:hidden">
          {t('guest.cold.line')}
        </p>

        <section
          aria-labelledby="contract-cold-services"
          className="flex flex-col gap-2 lg:gap-[22px]"
        >
          <GuestHeading id="contract-cold-services" number={number(1)}>
            {t('guest.cold.services.title')}
          </GuestHeading>
          <ul className="m-0 grid list-none grid-cols-2 border-y border-hair p-0 lg:grid-cols-4">
            {SERVICES.map(({ key, icon, now }, at) => (
              <li
                key={key}
                className={`flex flex-col gap-0.5 py-3.5 max-lg:odd:border-e max-lg:odd:border-hair max-lg:odd:pe-3.5 max-lg:even:ps-3.5 lg:gap-1 lg:px-7 lg:py-[30px] ${
                  at > 1 ? 'max-lg:border-t max-lg:border-hair' : ''
                } ${at > 0 ? 'lg:border-s lg:border-hair' : ''}`}
              >
                <span aria-hidden="true" className="text-primary-text/75">
                  <Icon name={icon} size={18} className="lg:size-7" />
                </span>
                <span className="text-[13px] leading-[1.6] font-semibold lg:mt-2.5 lg:text-[17px]">
                  {t(`guest.cold.services.${key}.name`)}
                </span>
                <span className="text-[11px] leading-[1.6] font-light text-text-2 lg:text-[13px] lg:leading-[1.9]">
                  {t(`guest.cold.services.${key}.line`)}
                </span>
                {now && (
                  <span className={`text-[10px] font-semibold lg:mt-1 lg:text-[11px] ${GOLD}`}>
                    <span
                      aria-hidden="true"
                      className="me-1 inline-block size-1.5 rounded-full bg-current align-middle"
                    />
                    {t('guest.cold.services.now')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-[26px] lg:grid-cols-2 lg:gap-16">
          <section
            aria-labelledby="contract-cold-places"
            className="flex flex-col gap-3.5 lg:gap-[22px]"
          >
            <GuestHeading id="contract-cold-places" number={number(2)}>
              {t('guest.cold.places.title')}
            </GuestHeading>
            <ul className="m-0 grid list-none grid-cols-5 p-0">
              {PLACES.map(({ key, code }) => (
                <li
                  key={key}
                  className="flex flex-col items-center gap-1 py-1 not-last:border-e not-last:border-hair lg:gap-1.5 lg:py-2"
                >
                  <span
                    aria-hidden="true"
                    dir="ltr"
                    className={`text-[10px] font-medium tracking-[2px] lg:text-[11px] lg:tracking-[3px] ${GOLD}`}
                  >
                    {code}
                  </span>
                  <span className="text-[13px] font-medium whitespace-nowrap lg:text-base">
                    {t(`guest.cold.places.${key}`)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="contract-cold-path"
            className="flex flex-col gap-3.5 lg:gap-[22px]"
          >
            <GuestHeading id="contract-cold-path" number={number(3)}>
              {t('guest.cold.path.title')}
            </GuestHeading>
            <div className="relative lg:pt-2">
              <span
                aria-hidden="true"
                className="absolute inset-x-[6%] top-[5px] border-t border-hair lg:top-3.5"
              />
              <ol className="relative m-0 grid list-none grid-cols-6 p-0">
                {STEPS.map((key, at) => (
                  <li key={key} className="flex flex-col items-center gap-2.5 lg:gap-3">
                    <span
                      aria-hidden="true"
                      className={`size-[11px] rounded-full lg:size-[13px] ${
                        at === 0
                          ? 'bg-primary shadow-[0_0_0_5px_var(--tint)]'
                          : 'border border-text-3 bg-canvas'
                      }`}
                    />
                    <span
                      className={`text-[11px] lg:text-[13px] ${at === 0 ? 'font-bold text-primary-text' : 'text-text-2'}`}
                    >
                      {t(`guest.cold.path.${key}`)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>

        <section aria-labelledby="contract-cold-faq" className="flex flex-col gap-2 lg:gap-3">
          <GuestHeading id="contract-cold-faq" number={number(4)}>
            {t('guest.cold.faqTitle')}
          </GuestHeading>
          <FaqList
            items={FAQ.map((key) => ({
              id: key,
              question: t(`guest.faq.${key}.q`),
              answer: t(`guest.faq.${key}.a`),
            }))}
          />
        </section>
      </div>

      {/* III. The action: always on screen, above the tabs on phones, at the foot on laptops. */}
      <GuestActionBar access={access} page="contract" />
    </div>
  );
}
