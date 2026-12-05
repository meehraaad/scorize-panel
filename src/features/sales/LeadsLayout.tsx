import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { OldCrmNotice } from './components/OldCrmNotice';

/** The page frame of the seller's customers list and of their calendar (each its own nav tab). */
export default function LeadsLayout() {
  return (
    <PageStack>
      <OldCrmNotice />
      <Outlet />
    </PageStack>
  );
}
