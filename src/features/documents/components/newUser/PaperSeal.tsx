import { Icon } from '@/components/ui/Icon';

/** The title on the page: drawn, in the language such texts are written in. */
const SOP = 'Statement of Purpose';

const LINES = [
  'w-[92%]',
  'w-full',
  'w-[84%]',
  'w-[96%]',
  'w-[60%]',
  'mt-1 w-[88%] lg:mt-2',
  'w-[94%] max-lg:hidden',
  'w-[70%] max-lg:hidden',
];

/**
 * The guest documents hero's picture: a statement of purpose being written, on ivory, and a gold
 * seal with the upload arrow on its corner (your file in, our words out). Hidden from screen readers.
 */
export function PaperSeal() {
  return (
    <div
      aria-hidden="true"
      className="relative h-[150px] w-full lg:h-[360px] lg:w-[420px] lg:flex-none"
    >
      <div className="absolute top-2 left-1/2 h-[140px] w-[118px] [transform:translateX(-50%)_translateX(-20px)_rotate(-6deg)] rounded-xl border border-white/18 bg-white/8 lg:top-10 lg:h-[280px] lg:w-[230px] lg:[transform:translateX(-50%)_translateX(-35px)_rotate(-6deg)] lg:rounded-[18px]" />
      <div className="absolute top-0 left-1/2 flex h-[146px] w-[124px] [transform:translateX(-50%)_translateX(8px)_rotate(4deg)] flex-col gap-[7px] rounded-xl bg-[#fffaf4] px-[13px] py-3.5 shadow-[0_20px_40px_-16px_rgb(20_2_14/0.75)] lg:top-[30px] lg:h-[290px] lg:w-[240px] lg:[transform:translateX(-50%)_translateX(20px)_rotate(4deg)] lg:gap-3 lg:rounded-[18px] lg:px-6 lg:py-7">
        <span dir="ltr" className="font-serif text-[9px] text-[#6e1050] italic lg:text-sm">
          {SOP}
        </span>
        {LINES.map((width, at) => (
          <span
            key={width}
            className={`h-1 rounded-full lg:h-1.5 ${width} ${at < 3 ? 'bg-[#eadfe3]' : 'bg-[#f1e9ec]'}`}
          />
        ))}
      </div>
      <span className="absolute top-24 left-1/2 flex size-[50px] -translate-x-[86px] items-center justify-center rounded-full bg-[radial-gradient(circle_at_50%_35%,#f6dcae,#c9a46a)] text-[#4f0b39] shadow-[0_0_0_4px_rgb(246_220_174/0.25),0_12px_26px_-10px_rgb(20_2_14/0.7)] lg:top-[230px] lg:size-[84px] lg:-translate-x-[170px] lg:shadow-[0_0_0_7px_rgb(246_220_174/0.22),0_18px_36px_-12px_rgb(20_2_14/0.7)]">
        <Icon name="upload" size={20} className="lg:size-[30px]" />
      </span>
    </div>
  );
}
