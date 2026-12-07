import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import * as capture from './captureInstallPrompt';
import type { AndroidInstallEvent } from './captureInstallPrompt';
import { SNOOZE_DAYS, type InstallPlatform } from './install';
import { markPanelOpen } from './panelOpen';
import InstallPrompt, { RETRY_MS, SETTLE_MS } from './InstallPrompt';

const SNOOZE_KEY = 'scorize.pwaInstallSnoozedUntil';
let closePanel: (() => void) | undefined;

function show(platform: InstallPlatform = 'android', path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <InstallPrompt platform={platform} />
    </MemoryRouter>,
  );
}

function openPanel() {
  act(() => {
    closePanel = markPanelOpen();
  });
}

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

// The offer is the dialog with a title (the other popup in one test has none).
const sheet = () => document.querySelector('dialog[aria-labelledby]');
const isOpen = () => sheet()?.hasAttribute('open') ?? false;

function fakeInstallEvent() {
  const event = new Event('beforeinstallprompt') as AndroidInstallEvent;
  const prompt = vi.fn(() => Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }));
  Object.assign(event, { prompt });
  return { event, prompt };
}

beforeAll(async () => {
  await i18n.loadNamespaces('pwa');
});

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});

afterEach(() => {
  closePanel?.();
  closePanel = undefined;
  act(() => capture.forgetAndroidPrompt());
  vi.useRealTimers();
});

describe('the install offer', () => {
  it('waits for a panel page: never over login or while the session loads', () => {
    show('android', '/login');
    wait(SETTLE_MS * 5);
    expect(isOpen()).toBe(false);
    openPanel();
    wait(SETTLE_MS - 1);
    expect(isOpen()).toBe(false);
    wait(1);
    expect(isOpen()).toBe(true);
  });

  it('never opens over the new-hire form', () => {
    show('android', '/me/onboarding');
    openPanel();
    wait(SETTLE_MS * 5);
    expect(isOpen()).toBe(false);
  });

  it('waits for another popup to close first', () => {
    const other = document.createElement('dialog');
    other.setAttribute('open', '');
    document.body.append(other);
    show();
    openPanel();
    wait(SETTLE_MS + RETRY_MS * 2);
    expect(isOpen()).toBe(false);
    other.remove();
    wait(RETRY_MS);
    expect(isOpen()).toBe(true);
  });

  it('stays away for 14 days once closed, then comes back', () => {
    show();
    openPanel();
    wait(SETTLE_MS);
    fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }));
    expect(sheet()).toBeNull();
    const until = Number(localStorage.getItem(SNOOZE_KEY));
    expect(until - Date.now()).toBe(SNOOZE_DAYS * 24 * 60 * 60_000);

    const { unmount } = show();
    wait(SETTLE_MS * 5);
    expect(sheet()).toBeNull();
    unmount();

    vi.setSystemTime(until + 1);
    show();
    wait(SETTLE_MS);
    expect(isOpen()).toBe(true);
  });

  it('shows the ⋮ steps, not a dead install button, when Chrome offered nothing', () => {
    show();
    openPanel();
    wait(SETTLE_MS);
    expect(screen.queryByRole('button', { name: 'نصب اسکورایز' })).toBeNull();
    expect(screen.getByText('منوی ⋮ کروم را باز کنید')).toBeInTheDocument();
  });

  it('install offered before login: the button opens Chrome’s prompt once', async () => {
    const { event, prompt } = fakeInstallEvent();
    // Chrome's event arrives at the app's start, before anyone logs in.
    act(() => capture.keepAndroidPrompt(event));

    show();
    openPanel();
    wait(SETTLE_MS);
    const install = screen.getByRole('button', { name: 'نصب اسکورایز' });
    fireEvent.click(install);
    fireEvent.click(install);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(capture.androidPrompt).toBeNull();
    expect(sheet()).toBeNull();
  });

  it('closes once the app is installed', () => {
    show();
    openPanel();
    wait(SETTLE_MS);
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(sheet()).toBeNull();
  });

  it('sends other iPhone browsers to Safari with the panel link', () => {
    show('iphone-other');
    openPanel();
    wait(SETTLE_MS);
    expect(screen.getByRole('heading', { name: 'برای نصب، در سافاری باز کنید' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'کپی لینک پنل' })).toBeInTheDocument();
  });
});
