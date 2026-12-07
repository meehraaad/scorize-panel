import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useModal } from '@/components/ui/useModal';
import { copyText } from '@/lib/clipboard';
import { toast } from '@/lib/toast';
import {
  forgetAndroidPrompt,
  getAndroidPrompt,
  isInstallSnoozed,
  snoozeInstall,
  subscribeToAndroidPrompt,
  type InstallPlatform,
} from './install';
import styles from './InstallPrompt.module.css';
import { isPanelOpen, subscribePanelOpen } from './panelOpen';

/** After a panel page opens: lets the page settle and gives Chrome time to offer installation. */
export const SETTLE_MS = 1500;
/** Another popup is open (finance asks, a page's own dialog): look again this much later. */
export const RETRY_MS = 2000;

// The band's optional artwork (PROMPTS.md): used once its file is in images/, nothing to change.
const ART = Object.values(
  import.meta.glob<string>('./images/band.webp', { eager: true, query: '?url', import: 'default' }),
)[0];

type StepIcon = 'share' | 'add' | 'menu' | 'check';

function GuideIcon({ name }: { name: StepIcon }) {
  if (name === 'check') return <Icon name="check" size={20} />;
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'share' && <path d="M8 8H5.5v13h13V8H16M12 14V2m-4 4 4-4 4 4" />}
      {name === 'add' && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8.5v7m-3.5-3.5h7" />
        </>
      )}
      {name === 'menu' && (
        <g fill="currentColor" stroke="none">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </g>
      )}
    </svg>
  );
}

type StepKey =
  | 'android.menu'
  | 'android.install'
  | 'android.confirm'
  | 'iphone.share'
  | 'iphone.addToHome'
  | 'iphone.confirm';

const STEPS: Record<'android' | 'iphone', [StepIcon, StepKey][]> = {
  android: [
    ['menu', 'android.menu'],
    ['add', 'android.install'],
    ['check', 'android.confirm'],
  ],
  iphone: [
    ['share', 'iphone.share'],
    ['add', 'iphone.addToHome'],
    ['check', 'iphone.confirm'],
  ],
};

/**
 * «اسکورایز را به صفحهٔ اصلی اضافه کنید»: the install offer on phones, mounted by WorkspaceLayout
 * for a logged-in user. It opens only once a panel page is on screen (never over login, /choose or
 * the new-hire form) and no other popup is open. Android with Chrome's install event gets the
 * native install button; Android without it the ⋮ menu steps; iPhone Safari the Share steps; other
 * iPhone browsers a link to open in Safari. Any close hides it for 14 days on this device.
 */
export default function InstallPrompt({ platform }: { platform: InstallPlatform }) {
  const { t } = useTranslation('pwa');
  const { pathname } = useLocation();
  const panelOpen = useSyncExternalStore(subscribePanelOpen, isPanelOpen);
  const androidPrompt = useSyncExternalStore(subscribeToAndroidPrompt, getAndroidPrompt);
  const [stage, setStage] = useState<'waiting' | 'open' | 'closed'>(() =>
    isInstallSnoozed() ? 'closed' : 'waiting',
  );
  const [installing, setInstalling] = useState(false);
  const blocked = !panelOpen || pathname.includes('/me/onboarding');

  function close() {
    snoozeInstall();
    setStage('closed');
  }

  useEffect(() => {
    if (stage !== 'waiting' || blocked) return;
    let timer = window.setTimeout(function tryOpen() {
      if (document.querySelector('dialog[open]')) {
        timer = window.setTimeout(tryOpen, RETRY_MS);
        return;
      }
      setStage('open');
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [stage, blocked]);

  useEffect(() => {
    if (stage === 'closed') return;
    const installed = () => close();
    window.addEventListener('appinstalled', installed);
    return () => window.removeEventListener('appinstalled', installed);
  }, [stage]);

  // Focus starts on the close button (MDN <dialog>: autofocus inside, no tabindex on the dialog).
  const modal = useModal({ open: stage === 'open', onClose: close });
  const titleId = useId();
  const leadId = useId();

  if (stage === 'closed') return null;

  async function install() {
    const event = getAndroidPrompt();
    if (!event || installing) return;
    setInstalling(true);
    forgetAndroidPrompt(); // One prompt per event, whatever the answer.
    try {
      await event.prompt(); // From the click: Chrome needs a user action.
    } catch {
      // Chrome refused to show it: nothing more to offer now.
    }
    modal.close();
  }

  const native = platform === 'android' && androidPrompt !== null;
  const handoff = platform === 'iphone-other';
  const steps = native || handoff ? null : STEPS[platform === 'android' ? 'android' : 'iphone'];

  return (
    <dialog
      aria-labelledby={titleId}
      aria-describedby={leadId}
      {...modal.props}
      className={styles.sheet}
    >
      {stage === 'open' && (
        <div className={styles.body}>
          <span className={styles.handle} aria-hidden="true" />
          <div className={styles.content}>
            <div
              className={styles.band}
              data-art={ART ? '' : undefined}
              style={ART ? ({ '--band-art': `url("${ART}")` } as CSSProperties) : undefined}
            >
              <span className={styles.slot} aria-hidden="true" />
              <span className={styles.app}>
                <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
                <span className={styles.plus} aria-hidden="true">
                  <Icon name="plus" size={12} />
                </span>
              </span>
              <span className={styles.slot} aria-hidden="true" />
              <span className={styles.slot} aria-hidden="true" />
              <button
                type="button"
                className={styles.close}
                aria-label={t('close')}
                autoFocus
                onClick={modal.close}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div>
              <h2 id={titleId} className={styles.title}>
                {t(handoff ? 'iphone.openInSafari' : 'title')}
              </h2>
              <p id={leadId} className={styles.lead}>
                {t(handoff ? 'iphone.handoff' : 'lead')}
              </p>
            </div>
            {steps && (
              <ol className={styles.steps}>
                {steps.map(([icon, key]) => (
                  <li key={key}>
                    <span className={styles.stepIcon}>
                      <GuideIcon name={icon} />
                    </span>
                    <span>
                      <span className={styles.stepTitle}>{t(`${key}.title` as const)}</span>
                      <span className={styles.stepHint}>{t(`${key}.hint` as const)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {handoff && <PanelLink />}
          </div>
          <div className={styles.actions}>
            {native && (
              <Button size="lg" disabled={installing} onClick={() => void install()}>
                <Icon name="download" size={18} />
                {t('install')}
              </Button>
            )}
            {handoff && <CopyLinkButton />}
            {steps ? (
              <Button size="lg" variant="outline" onClick={modal.close}>
                {t('gotIt')}
              </Button>
            ) : (
              <Button size="lg" variant="quiet" onClick={modal.close}>
                {t(handoff ? 'iphone.continueHere' : 'later')}
              </Button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

const panelLink = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;

function PanelLink() {
  const { t } = useTranslation('pwa');
  return (
    <label className={styles.link}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" fill="currentColor" />
      </svg>
      <span className="sr-only">{t('iphone.panelLink')}</span>
      <input
        id="pwa-panel-link"
        type="text"
        dir="ltr"
        readOnly
        value={panelLink()}
        onFocus={(event) => event.currentTarget.select()}
      />
    </label>
  );
}

function CopyLinkButton() {
  const { t } = useTranslation('pwa');
  const self = useRef<HTMLButtonElement>(null);
  async function copy() {
    try {
      await copyText(panelLink(), self.current?.closest('dialog') ?? document.body);
      toast.success(t('iphone.copied'));
    } catch {
      const input = document.getElementById('pwa-panel-link') as HTMLInputElement | null;
      input?.focus();
      input?.select();
      toast.error(t('iphone.copyManually'));
    }
  }
  return (
    <Button ref={self} size="lg" onClick={() => void copy()}>
      <Icon name="copy" size={18} />
      {t('iphone.copyLink')}
    </Button>
  );
}
