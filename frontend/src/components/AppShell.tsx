'use client';

import { useApp } from '@/context/AppContext';
import type { AdminPageKey } from '@/types';
import { Overlays } from './Overlays';
import { Topbar } from './Topbar';
import { AnalyticsView } from './views/AnalyticsView';
import { BookingsView } from './views/BookingsView';
import { DashboardView } from './views/DashboardView';
import { EquipmentView } from './views/EquipmentView';
import { FarmersView } from './views/FarmersView';
import { FinanceView } from './views/FinanceView';
import { GenericView } from './views/GenericView';
import { FarmerView, OperatorView } from './views/RoleViews';
import { ScheduleView } from './views/ScheduleView';

function AdminContent({ page }: { page: AdminPageKey }) {
  switch (page) {
    case 'dashboard':
      return <DashboardView />;
    case 'bookings':
      return <BookingsView />;
    case 'farmers':
      return <FarmersView />;
    case 'equipment':
      return <EquipmentView />;
    case 'schedule':
      return <ScheduleView />;
    case 'payments':
    case 'invoices':
    case 'khata':
      return <FinanceView type={page} />;
    case 'analytics':
      return <AnalyticsView />;
    default:
      return <GenericView page={page} />;
  }
}

export function AppShell() {
  const { role, page } = useApp();

  return (
    <>
      <div className={`obs-shell ${role !== 'admin' ? 'role-mode' : ''}`} id="appShell">
        <Topbar />
        <main className="obs-main">
          <div className="obs-page-wrap" id="pageContent">
            {role === 'operator' ? (
              <OperatorView />
            ) : role === 'farmer' ? (
              <FarmerView />
            ) : (
              <AdminContent page={page as AdminPageKey} />
            )}
          </div>
        </main>
      </div>
      <Overlays />
    </>
  );
}
