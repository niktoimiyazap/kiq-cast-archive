import type { ReactNode } from 'react';
import type { PageId } from '../../types/navigation';
import { AppFooter } from './AppFooter';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { AppMobileNavigation } from './AppMobileNavigation';
import { NavigationProgress } from './NavigationProgress';
import { UploadDraftReminder } from '../profile/UploadDraftReminder';

type AppShellProps = {
  activePage: PageId;
  children: ReactNode;
};

export const AppShell = ({ activePage, children }: AppShellProps) => {
  return (
    <div className="app-shell">
      <NavigationProgress />
      <AppHeader />
      <AppSidebar activePage={activePage} />
      <AppMobileNavigation />
      <main className="app-content">{children}</main>
      <AppFooter />
      <UploadDraftReminder />
    </div>
  );
};
