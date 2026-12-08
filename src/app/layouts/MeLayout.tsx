import { Outlet, useMatch } from 'react-router';
import { MeTabs } from '@/features/hr/me/MeTabs';

/**
 * «من» (/me): a staff member's own pages under one row of tabs (`MeTabs`). «این ماه» puts its score
 * above the tabs (artboard «من»), so it draws the row itself; every other page has it on top.
 */
export function MeLayout() {
  const home = useMatch({ path: '/me', end: true });
  return (
    <div className="flex flex-col gap-4">
      {!home && <MeTabs />}
      <Outlet />
    </div>
  );
}
