import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { movedToExecutive } from './moved';

// The supervisor panel retired (src/lib/applicant/onServer.ts).
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, supervisorRetired: true, clientServices: true } };
});

const MARYAM = 2; // supervisor and writer, in the executive panel (src/mocks/supervisor.ts)

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('en');
  localStorage.setItem('scorize.mock.session', String(MARYAM));
});

describe('the retired supervisor panel', () => {
  it('maps its pages to the executive panel', () => {
    const at = (path: string) => movedToExecutive(new URL(`https://scorize.com/panel${path}`));
    expect(at('/supervisor')).toBe('/executive/today');
    expect(at('/supervisor/files?stage=applying')).toBe('/executive/customers?stage=applying');
    expect(at('/supervisor/reports')).toBe('/executive/reports');
    // Case files, tasks and the manager's pages keep their own redirects.
    expect(at('/supervisor/files/1227/documents')).toBeNull();
    expect(at('/supervisor/tasks')).toBeNull();
    expect(at('/supervisor/manager/team')).toBeNull();
  });

  it.each([
    ['/supervisor', '/executive/today'],
    ['/supervisor/files', '/executive/customers'],
    ['/supervisor/reports', '/executive/reports'],
    ['/supervisor/files/1227/documents', '/executive/customers/1227/documents'],
  ])('opens %s in the executive panel', async (from, to) => {
    const router = renderApp(from);
    await waitFor(() => expect(router.state.location.pathname).not.toMatch(/^\/supervisor/));
    expect(router.state.location.pathname.startsWith(to.split('/').slice(0, 3).join('/'))).toBe(
      true,
    );
  });
});
