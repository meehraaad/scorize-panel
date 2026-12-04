import type { IconName } from '@/components/ui/Icon';

/**
 * The «اسکورایز پیامک» guide, in order (lang `docs/finance/shortcut-iphone-guide-fa.md`). Each
 * step's words are `finance:devices.guide.steps.<id>` and its picture `./images/<id>.webp`
 * (PROMPTS.md): until the picture is there, the dialog draws a phone frame with `icon`.
 */
export const GUIDE_STEPS = [
  { id: 'install', icon: 'download' },
  { id: 'open', icon: 'play' },
  { id: 'code', icon: 'grid' },
  { id: 'contact', icon: 'userPlus' },
  { id: 'automation', icon: 'settings' },
  { id: 'test', icon: 'check' },
] as const satisfies readonly { id: string; icon: IconName }[];

export type GuideStepId = (typeof GUIDE_STEPS)[number]['id'];

/** The pictures that exist, by step id (a missing one is simply absent). */
const FILES = import.meta.glob<string>('./images/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const GUIDE_IMAGES: Partial<Record<GuideStepId, string>> = Object.fromEntries(
  Object.entries(FILES).map(([path, url]) => [/\/([\w-]+)\.webp$/.exec(path)?.[1] ?? path, url]),
);
