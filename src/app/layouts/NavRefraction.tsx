import { useEffect, useState, type RefObject } from 'react';
import { capsuleDisplacementMap } from '@/lib/glass/refraction';

/**
 * The `#nav-liquid` SVG filter the bottom tabs' `liquid-bar-refract` backdrop reads: the page
 * behind the bar shifted inwards along its rim (a lens edge). Redrawn when the bar's size changes.
 */
export default function NavRefraction({ bar }: { bar: RefObject<HTMLElement | null> }) {
  const [map, setMap] = useState<{ href: string; w: number; h: number } | null>(null);

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let last = '';
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const key = `${Math.round(width)}x${Math.round(height)}`;
      if (!width || !height || key === last) return;
      last = key;
      setMap({ href: capsuleDisplacementMap(width, height), w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [bar]);

  if (!map) return null;
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter
        id="nav-liquid"
        x="0"
        y="0"
        width={map.w}
        height={map.h}
        filterUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        <feImage
          href={map.href}
          x="0"
          y="0"
          width={map.w}
          height={map.h}
          result="map"
          preserveAspectRatio="none"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          scale="28"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  );
}
