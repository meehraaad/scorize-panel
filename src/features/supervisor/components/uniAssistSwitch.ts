import type { CaseApplication, CaseApplications } from '../api';

/**
 * The uni-assist switch of the editor: an application in Germany, or a new one on a case going to
 * Germany (Django refuses it when the new one isn't for Germany).
 */
export function uniAssistSwitch(
  data: CaseApplications,
  application: CaseApplication | null | undefined,
  country?: string | null,
): { uniAssist?: { ready: boolean } } {
  const account = data.uni_assist;
  if (!account?.available) return {};
  const germany = application
    ? application.germany === true
    : country === undefined || country === null || country === account.country;
  return germany ? { uniAssist: { ready: account.username !== '' } } : {};
}
