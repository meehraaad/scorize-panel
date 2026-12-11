import { GlassLens } from '@/vendor/liquid-glass/glass-lens';

/** The bottom tabs' travelling glass lens (lazy: only devices that pass glassNavCapable load it). */
export default function NavLens({ value }: { value: string }) {
  return <GlassLens value={value} />;
}
