import type { IconName } from '@/components/ui/Icon';

/**
 * The «اتصال گوشی و پیامک» popup's steps, in order (lang `docs/finance/shortcut-iphone-guide-fa.md`).
 * Each step's words are `finance:devices.setup.steps.<id>` and its picture `./images/<id>.webp`
 * (PROMPTS.md): until the picture is there, the popup draws a phone frame with `icon`. `where` says
 * where to act: on the phone, or right here in the panel. The last step has no picture: it is the tool.
 */
export const SETUP_STEPS = [
  { id: 'install', icon: 'download', where: 'phone' },
  { id: 'open', icon: 'play', where: 'phone' },
  { id: 'code', icon: 'grid', where: 'phone' },
  { id: 'contact', icon: 'userPlus', where: 'phone' },
  { id: 'automation', icon: 'settings', where: 'phone' },
  { id: 'samples', icon: 'check', where: 'page' },
] as const satisfies readonly { id: string; icon: IconName; where: 'phone' | 'page' }[];

export type SetupStepId = (typeof SETUP_STEPS)[number]['id'];

/** The pictures that exist, by step id (a missing one is simply absent). */
const FILES = import.meta.glob<string>('./images/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const SETUP_IMAGES: Partial<Record<string, string>> = Object.fromEntries(
  Object.entries(FILES).map(([path, url]) => [/\/([\w-]+)\.webp$/.exec(path)?.[1] ?? path, url]),
);
