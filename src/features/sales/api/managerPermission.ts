/**
 * Django permission of the sales manager's section (SupportStaff Meta: can_assign_to_seller). On
 * its own so the routes can read it without the manager's API in the first load.
 */
export { SALES_MANAGER_PERMISSION as MANAGER_PERMISSION } from '@/lib/sales/manager';
