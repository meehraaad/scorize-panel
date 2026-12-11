import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';

/** Two lines of a sample card's text, drawn as bars. */
function Lines({ light }: { light: boolean }) {
  return (
    <>
      <span
        className={`h-[7px] w-[70%] rounded-full lg:h-2 ${light ? 'bg-[#eadfe3]' : 'bg-white/30'}`}
      />
      <span
        className={`h-1.5 w-[45%] rounded-full lg:h-[7px] ${light ? 'bg-[#f1e9ec]' : 'bg-white/16'}`}
      />
    </>
  );
}

/**
 * A window onto the panel, on the guest applications hero: three request cards fanned out, one
 * awaiting approval, one submitted, and in front, in ivory with a gold check, the good answer.
 * A picture, so hidden from screen readers.
 */
export function SampleCards() {
  const { t } = useTranslation('applications');
  return (
    <div
      aria-hidden="true"
      className="relative h-[230px] w-full lg:h-[340px] lg:w-[440px] lg:flex-none"
    >
      <div className="absolute top-[18px] left-1/2 flex w-[250px] [transform:translateX(-50%)_rotate(-7deg)_translate(-34px,6px)] flex-col gap-2 rounded-[18px] border border-white/16 bg-white/7 px-4 py-3.5 lg:top-[30px] lg:w-[320px] lg:[transform:translateX(-50%)_rotate(-7deg)_translate(-48px,6px)] lg:gap-2.5 lg:rounded-[22px] lg:px-5 lg:py-[18px]">
        <span className="self-start rounded-full border border-[#e9c98f]/50 px-2 py-0.5 text-[10px] text-[#f3dcae] lg:px-2.5 lg:text-[11px]">
          {t('guest.cold.sample.awaiting')}
        </span>
        <Lines light={false} />
      </div>
      <div className="absolute top-10 left-1/2 flex w-[250px] [transform:translateX(-50%)_rotate(5deg)_translate(30px,4px)] flex-col gap-2 rounded-[18px] border border-white/20 bg-white/10 px-4 py-3.5 lg:top-16 lg:w-[320px] lg:[transform:translateX(-50%)_rotate(5deg)_translate(44px,4px)] lg:gap-2.5 lg:rounded-[22px] lg:px-5 lg:py-[18px]">
        <span className="self-start rounded-full bg-white/14 px-2 py-0.5 text-[10px] text-white lg:px-2.5 lg:text-[11px]">
          {t('guest.cold.sample.sent')}
        </span>
        <Lines light={false} />
      </div>
      <div className="absolute top-[86px] left-1/2 flex w-[270px] -translate-x-1/2 items-center gap-3.5 rounded-[20px] bg-[#fffaf4] px-[18px] py-4 text-[#24161f] shadow-[0_24px_50px_-18px_rgb(20_2_14/0.7)] lg:top-[140px] lg:w-[350px] lg:gap-4 lg:rounded-3xl lg:px-[22px] lg:py-5">
        <span className="flex size-11 flex-none items-center justify-center rounded-full bg-[radial-gradient(circle_at_50%_35%,#fff6e8,#efc995)] text-[#6e1050] shadow-[0_0_0_4px_#f6ead8] lg:size-[54px] lg:shadow-[0_0_0_5px_#f6ead8]">
          <Icon name="check" size={20} />
        </span>
        <span className="flex flex-1 flex-col gap-1.5 lg:gap-2">
          <span className="text-[13px] font-bold text-[#6e1050] lg:text-[15px]">
            {t('guest.cold.sample.yes')}
          </span>
          <Lines light />
        </span>
      </div>
      <span className="absolute inset-x-0 bottom-0 text-center text-[10px] text-white/55 lg:bottom-[18px] lg:text-[11px]">
        {t('guest.cold.sample.caption')}
      </span>
    </div>
  );
}
