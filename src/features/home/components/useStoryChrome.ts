import { useLayoutEffect } from 'react';
import { useTheme } from '@/lib/theme/ThemeProvider';
import { syncBrowserThemeColor } from '@/lib/theme/theme';
import type { StoryTone } from './HomeSlider';

function setStoryColor(color: string) {
  const { style } = document.documentElement;
  if (color) style.setProperty('--story-chrome', color);
  else style.removeProperty('--story-chrome');
  syncBrowserThemeColor();
}

export function useStoryChrome(tone: StoryTone | undefined) {
  const { theme } = useTheme();

  useLayoutEffect(() => {
    const color = tone
      ? getComputedStyle(document.documentElement).getPropertyValue(`--story-${tone}-top`).trim()
      : '';
    setStoryColor(color);
  }, [theme, tone]);

  useLayoutEffect(() => () => setStoryColor(''), []);
}
