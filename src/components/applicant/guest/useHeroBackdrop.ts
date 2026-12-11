import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/**
 * A guest page's gradient hero on phones starts at the very top of the screen, behind the header
 * and the case switch: `style` gives its backdrop the distance to climb (`--hero-top`). While the
 * hero is under the header, `over` is true, and the header goes light on it (`data-stories-over`,
 * as over the home's stories).
 */
export function useHeroBackdrop<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [top, setTop] = useState(0);
  const [over, setOver] = useState(true);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      setTop(element.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOver(entry?.isIntersecting ?? false);
      },
      { rootMargin: '-64px 0px 0px 0px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, over, style: { '--hero-top': `-${top}px` } as CSSProperties };
}
