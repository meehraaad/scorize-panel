import { Icon } from '@/components/ui/Icon';

export function PhoneArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative grid h-36 place-items-center overflow-hidden rounded-card md:col-start-2 md:row-start-1 md:h-full"
    >
      <div className="relative grid size-32 place-items-center text-luxe-gold-light md:size-80">
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle,var(--luxe-glow),transparent_68%)]" />
        <div className="absolute inset-0 rounded-full border border-current opacity-10" />
        <div className="absolute inset-[13%] rounded-full border border-current opacity-20" />
        <div className="absolute inset-[26%] rounded-full border border-current opacity-30" />
        <div className="absolute start-[24%] top-[23%] size-2 rounded-full bg-current shadow-[0_0_16px_var(--luxe-gold)]" />
        <div className="absolute end-[10%] bottom-[23%] size-1.5 rounded-full bg-current opacity-60" />
        <div className="relative grid size-14 place-items-center rounded-full border border-current/40 shadow-hero bg-luxe-soft md:size-26">
          <Icon name="phone" className="size-6 md:size-11" />
        </div>
      </div>
    </div>
  );
}
