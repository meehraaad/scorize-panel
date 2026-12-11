import { useEffect } from 'react';

/** Room kept between the content and the screen's or keyboard's edge. */
const GAP = 16;
/** The visual viewport must be this much shorter than the window to count as "keyboard open". */
const KEYBOARD_MIN = 120;

const isShown = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLElement && element.offsetHeight > 1;

/**
 * Phones: when the on-screen keyboard opens over a login step, scroll so the focused field (label
 * to hint) and its form's main button are both above the keyboard. Browsers alone only bring the
 * input's own box into view, so "Continue" stays hidden under the keyboard. When the two don't fit
 * together, the field wins. Nothing moves while the keyboard is closed or the page is zoomed.
 */
export function useKeepAboveKeyboard() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame = 0;
    let later = 0;

    const place = () => {
      frame = 0;
      const field = document.activeElement;
      if (!(field instanceof HTMLInputElement) || !field.form) return;
      if (window.innerHeight - viewport.height < KEYBOARD_MIN) return;
      if (Math.abs(viewport.scale - 1) > 0.01) return;

      const box = field.getBoundingClientRect();
      const label = field.labels?.[0] ?? null;
      const message = field.getAttribute('aria-describedby');
      const hint = message ? document.getElementById(message) : null;
      const top = isShown(label) ? Math.min(box.top, label.getBoundingClientRect().top) : box.top;
      const fieldBottom = isShown(hint) ? hint.getBoundingClientRect().bottom : box.bottom;
      const submit = field.form.querySelector<HTMLElement>('button[type="submit"]');
      const submitBottom = isShown(submit) ? submit.getBoundingClientRect().bottom : fieldBottom;

      // Client coordinates of what the user can see above the keyboard.
      const visibleTop = viewport.offsetTop + GAP;
      const visibleBottom = viewport.offsetTop + viewport.height - GAP;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const bottom = Math.max(fieldBottom, submitBottom);
      if (bottom - top <= visibleBottom - visibleTop) {
        if (top >= visibleTop && bottom <= visibleBottom) return;
        // Bring the lower edge just above the keyboard; scrollIntoView also pans the visual viewport.
        const target = bottom === submitBottom && submit ? submit : field;
        target.style.scrollMarginBottom = `${GAP + bottom - target.getBoundingClientRect().bottom}px`;
        target.scrollIntoView({ block: 'end', behavior: smooth ? 'smooth' : 'auto' });
      } else if (top < visibleTop || fieldBottom > visibleBottom) {
        field.style.scrollMarginTop = `${GAP + box.top - top}px`;
        field.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    // The keyboard opens a moment after focus; its resize is what places the step.
    // iOS pans to the input on its own once the keyboard is up: check again after it settles.
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLInputElement)) return;
      schedule();
      clearTimeout(later);
      later = window.setTimeout(schedule, 450);
    };

    document.addEventListener('focusin', onFocus);
    viewport.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      document.removeEventListener('focusin', onFocus);
      viewport.removeEventListener('resize', schedule);
    };
  }, []);
}
