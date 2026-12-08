import { ON_SERVER } from '@/lib/applicant/onServer';
import type { SessionUser } from './session';

/**
 * Roles decide which panels a user can open. The rules mirror the Django properties the current
 * site uses (user_profile/models.py: is_seller, is_executer, is_user_country_supervisor; the
 * can_write_* permissions), so both sites show the same panels to the same people.
 * The API still checks every request; roles here only shape the UI.
 */

/** apply/types.py TeamType */
export const Team = {
  SALES: 0,
  EXECUTIVE: 1,
  MARKETING: 2,
  MANAGEMENT: 3,
  SUPPORT: 4,
  TECHNICAL: 5,
  WRITING: 6,
  SEARCH: 7,
  LANGUAGE: 8,
  VISA: 9,
} as const;

export type Role =
  | 'applicant'
  | 'supervisor'
  | 'writer'
  | 'executive'
  | 'sales'
  | 'marketing'
  | 'founders'
  | 'hr'
  | 'finance';

/** ai.use_founders_assistant: the four partners (Django group `Founders`), and superusers. */
export const FOUNDERS_PERMISSION = 'use_founders_assistant';

/**
 * mail_server.manage_mailboxes: our mail servers and the applicants' mailboxes (executive panel >
 * executive management > mail).
 */
export const MAILBOXES_PERMISSION = 'manage_mailboxes';

/**
 * The two keys of management > messages (user_profile.manage_system_messages / _ready_): the
 * automatic messages and the ready ones. Given on management > access.
 */
export const SYSTEM_MESSAGES_PERMISSION = 'manage_system_messages';
export const READY_MESSAGES_PERMISSION = 'manage_ready_messages';
export const MESSAGES_PERMISSIONS = [
  SYSTEM_MESSAGES_PERMISSION,
  READY_MESSAGES_PERMISSION,
] as const;

/**
 * The finance panel's keys (src/features/finance/api.ts): receipts, the received list, all accounts
 * or the ones the person manages. Any of them opens the panel; each page checks its own.
 */
const FINANCE_PERMISSIONS = [
  'can_review_payment_receipt',
  'can_generate_payment_reports',
  'can_manage_all_wallet',
  'can_manage_wallet',
  // Money out (src/features/finance/api.ts `EXPENSES_PERMISSIONS`).
  'can_manage_all_expense',
  'can_manage_expense',
  'view_expense',
] as const;

/** attendance.manage_attendance: the HR panel's attendance section (src/features/attendance/api.ts). */
export const ATTENDANCE_PERMISSION = 'manage_attendance';

/** apply.can_manage_support_staff: the HR panel (src/features/hr/api.ts). */
const HR_PERMISSION = 'can_manage_support_staff';
/** human_resource.manage_pay: the HR panel's pay and unified staff reporting sections. */
const PAY_PERMISSION = 'manage_pay';

/**
 * apply.can_manage_office_hours: the HR panel's «تلفن» (the office line's hours). Alone, it opens
 * the panel for that section only.
 */
export const OFFICE_HOURS_PERMISSION = 'can_manage_office_hours';

/** apply.can_market: a marketer outside the marketing team (src/features/marketing/api.ts). */
const MARKETING_PERMISSION = 'can_market';

const WRITER_PERMISSIONS = [
  'can_write_sop',
  'can_write_cv',
  'can_write_recome',
  'can_write_ps',
  'can_write_ds',
  'can_write_pl',
];

function permissionSet(user: SessionUser) {
  return new Set([
    ...user.permissions.map((permission) => permission.codename),
    ...user.group_permissions.flatMap((group) => group.permissions.map((p) => p.codename)),
  ]);
}

/** Like Django's user.has_perm(): superusers have every permission. */
export function hasPermission(user: SessionUser, codename: string) {
  return user.is_superuser || permissionSet(user).has(codename);
}

/** Holds at least one of them (one codename: that one). */
export function hasAnyPermission(user: SessionUser, codenames: string | readonly string[]) {
  return (typeof codenames === 'string' ? [codenames] : codenames).some((codename) =>
    hasPermission(user, codename),
  );
}

/** user_is_support_staff(): has an active SupportStaff record. */
export function isActiveStaff(user: SessionUser) {
  return Boolean(user.staff?.is_active);
}

export function getRoles(user: SessionUser): Role[] {
  const staff = isActiveStaff(user);
  const team = user.staff?.team;
  const roles: Role[] = [];

  if (
    user.is_superuser ||
    // Same rule as the old React staff dashboard (/new-dashboard/): the executive team works on
    // applicant files. It reads only `staff.team` and `is_superuser` from whoami.
    (staff && team === Team.EXECUTIVE) ||
    // The visa team owns visa services (backend-changes.md SVC2) and works on the same files.
    (staff && team === Team.VISA) ||
    hasPermission(user, 'can_manage_applicant') ||
    // Country supervisors outside the executive team (backend-changes.md, R2).
    user.is_country_supervisor
  ) {
    roles.push('supervisor');
  }
  if (WRITER_PERMISSIONS.some((codename) => hasPermission(user, codename))) roles.push('writer');
  // The executive panel replaced the supervisor panel: everyone with the supervisor role works there
  // (a superuser too, without a staff record: the supervisor API lets them in).
  if (
    ((staff && user.email && user.executive_panel) || user.is_superuser) &&
    (roles.includes('supervisor') || roles.includes('writer'))
  ) {
    roles.push('executive');
  }
  // is_seller: needs an email and a sales or support team (or superuser).
  if (
    user.email &&
    (user.is_superuser || (staff && (team === Team.SALES || team === Team.SUPPORT)))
  ) {
    roles.push('sales');
  }
  // is_marketer: the marketing team, the key, or a superuser; the API also wants an active staff
  // record.
  if (
    ON_SERVER.marketing &&
    staff &&
    (user.is_superuser || team === Team.MARKETING || hasPermission(user, MARKETING_PERMISSION))
  )
    roles.push('marketing');
  // The management panel: the founders' assistant, the messages (either key) and access
  // (superusers). Each section checks its own key.
  if (
    ((ON_SERVER.foundersAssistant || ON_SERVER.siteHealth) &&
      hasPermission(user, FOUNDERS_PERMISSION)) ||
    (ON_SERVER.messageCenter && hasAnyPermission(user, MESSAGES_PERMISSIONS)) ||
    (ON_SERVER.accessPage && user.is_superuser)
  )
    roles.push('founders');
  // Human resources: staff files, joining and leaving, HR's tasks and calendar, and attendance.
  // The attendance key, or the office hours key, alone opens the panel for its section only.
  if (
    ON_SERVER.hr &&
    (hasPermission(user, HR_PERMISSION) ||
      hasPermission(user, PAY_PERMISSION) ||
      (ON_SERVER.attendance && hasPermission(user, ATTENDANCE_PERMISSION)) ||
      (ON_SERVER.officeHours && hasPermission(user, OFFICE_HOURS_PERMISSION)))
  )
    roles.push('hr');
  // Finance: money in (receipts, deposits, received, accounts). The API also wants an active staff
  // record.
  if (ON_SERVER.finance && isActiveStaff(user) && hasAnyPermission(user, FINANCE_PERMISSIONS))
    roles.push('finance');
  // The applicant panel: everyone without a work panel (no contract = the guest state, V7 design),
  // and staff who also have an applicant file of their own (`whoami.applicant`, R1).
  if (roles.length === 0 || user.applicant) roles.push('applicant');

  return roles;
}
