import { lazy } from 'react';

/** The account menu's «تنظیمات مالی» link, loaded when the menu opens (with the finance tabs' chunk). */
export const SettingsMenu = lazy(() =>
  import('./FinanceLayout').then((module) => ({ default: module.SettingsLink })),
);
