import { hasPermission } from '@/lib/auth/roles';
import type { SessionUser } from '@/lib/auth/session';

/** Django permission of the sales manager's section (SupportStaff Meta: can_assign_to_seller). */
export const SALES_MANAGER_PERMISSION = 'can_assign_to_seller';

/** The sales panel's contract builder (its kinds of contract), for links from other panels. */
export const CONTRACT_BUILDER_PATH = '/sales/manager/contracts/templates';

/** May open the contract builder (the sales manager's section). */
export const canBuildContracts = (user: SessionUser | null) =>
  user !== null && hasPermission(user, SALES_MANAGER_PERMISSION);
