import { describe, expect, it } from 'vitest';
import { Team, getRoles, hasPermission } from './roles';
import type { SessionUser } from './session';

const base: SessionUser = {
  id: 1,
  first_name: 'A',
  last_name: 'B',
  email: 'a@example.com',
  phone_number: null,
  staff: null,
  is_superuser: false,
  permissions: [],
  group_permissions: [],
  applicant: null,
  is_country_supervisor: false,
  last_workspace: null,
  workspace_mode: 'last',
};

const staff = (team: number, extra: Partial<SessionUser> = {}): SessionUser => ({
  ...base,
  staff: { id: 9, full_name: 'Staff', team, is_active: true },
  ...extra,
});

describe('roles', () => {
  it('gives an account with no work panel the applicant panel', () => {
    expect(getRoles(base)).toEqual(['applicant']);
  });

  it('maps teams like Django (sales and support are sellers)', () => {
    expect(getRoles(staff(Team.SALES))).toEqual(['sales']);
    expect(getRoles(staff(Team.SUPPORT))).toEqual(['sales']);
    expect(getRoles(staff(Team.EXECUTIVE))).toEqual(['supervisor']);
    // The visa team owns visa services (backend-changes.md SVC2).
    expect(getRoles(staff(Team.VISA))).toEqual(['supervisor']);
  });

  it('gives marketers the marketing panel, like User.is_marketer with a staff record', () => {
    expect(getRoles(staff(Team.MARKETING))).toEqual(['marketing']);
    const key = { permissions: [{ codename: 'can_market' }] };
    expect(getRoles(staff(Team.SALES, key))).toEqual(['sales', 'marketing']);
    // The API wants an active staff record too.
    expect(getRoles({ ...base, ...key })).toEqual(['applicant']);
  });

  it('needs an email to be a seller, like User.is_seller', () => {
    expect(getRoles(staff(Team.SALES, { email: null }))).toEqual(['applicant']);
  });

  it('reads writer permissions from groups too', () => {
    const writer = staff(Team.WRITING, {
      group_permissions: [{ name: 'Writers', permissions: [{ codename: 'can_write_cv' }] }],
    });
    expect(getRoles(writer)).toEqual(['writer']);
  });

  it('supports several roles at once', () => {
    const user = staff(Team.EXECUTIVE, { permissions: [{ codename: 'can_write_sop' }] });
    expect(getRoles(user)).toEqual(['supervisor', 'writer']);
  });

  it('ignores inactive staff', () => {
    expect(
      getRoles(
        staff(Team.EXECUTIVE, { staff: { id: 1, full_name: 'X', team: 1, is_active: false } }),
      ),
    ).toEqual(['applicant']);
  });

  it('adds the applicant panel for staff with their own applicant file', () => {
    const user = staff(Team.SALES, {
      applicant: {
        contract_status: 'active',
        accepted_the_terms: true,
        has_admission_features: true,
        has_visa_features: false,
        has_writing_features: false,
      },
    });
    expect(getRoles(user)).toEqual(['sales', 'applicant']);
  });

  it('gives country supervisors the supervisor panel', () => {
    expect(getRoles({ ...base, is_country_supervisor: true })).toEqual(['supervisor']);
  });

  it('opens the HR panel for the attendance key alone', () => {
    expect(getRoles({ ...base, permissions: [{ codename: 'manage_attendance' }] })).toEqual(['hr']);
  });

  it('opens the HR panel for the office hours key alone', () => {
    expect(getRoles({ ...base, permissions: [{ codename: 'can_manage_office_hours' }] })).toEqual([
      'hr',
    ]);
  });

  it('treats superusers as having every permission', () => {
    const admin = { ...base, is_superuser: true };
    expect(hasPermission(admin, 'anything')).toBe(true);
    // The executive panel too, with no staff record: it replaced the supervisor panel.
    expect(getRoles(admin)).toEqual([
      'supervisor',
      'writer',
      'executive',
      'sales',
      'founders',
      'hr',
    ]);
  });
});
