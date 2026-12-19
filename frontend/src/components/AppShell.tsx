'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  MapPin,
  Tractor,
  HardHat,
  CalendarRange,
  ClipboardCheck,
  Fuel,
  Wrench,
  Hammer,
  Package,
  FileText,
  IndianRupee,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Sprout,
  Bell,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import type { UserRole } from '@/types';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['owner', 'manager'] },
  { href: '/farmers', label: 'Farmers', icon: Users, roles: ['owner', 'manager', 'staff'] },
  { href: '/fields', label: 'Fields', icon: MapPin, roles: ['owner', 'manager', 'staff'] },
  { href: '/equipment', label: 'Equipment', icon: Tractor, roles: ['owner', 'manager', 'staff', 'operator'] },
  { href: '/operators', label: 'Operators', icon: HardHat, roles: ['owner', 'manager', 'staff'] },
  { href: '/bookings', label: 'Bookings & Calendar', icon: CalendarRange, roles: ['owner', 'manager', 'staff', 'operator'] },
  { href: '/jobs', label: 'Jobs', icon: ClipboardCheck, roles: ['owner', 'manager', 'staff', 'operator'] },
  { href: '/fuel', label: 'Fuel Logs', icon: Fuel, roles: ['owner', 'manager', 'staff', 'operator'] },
  { href: '/maintenance', label: 'Maintenance', icon: Wrench, roles: ['owner', 'manager', 'staff'] },
  { href: '/tools', label: 'Small Tools', icon: Hammer, roles: ['owner', 'manager', 'staff'] },
  { href: '/inventory', label: 'Spare Parts', icon: Package, roles: ['owner', 'manager', 'staff'] },
  { href: '/invoices', label: 'Invoices', icon: FileText, roles: ['owner', 'manager', 'staff'] },
  { href: '/payments', label: 'Payments & Credit', icon: IndianRupee, roles: ['owner', 'manager', 'staff'] },
  { href: '/users', label: 'Users & Roles', icon: ShieldCheck, roles: ['owner'] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isManager, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isManager) return;
    let active = true;
    apiRequest<unknown[]>('/api/alerts/maintenance')
      .then((res) => {
        if (active) setAlertCount(Array.isArray(res) ? res.length : 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isManager, pathname]);

  const items = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0f2417] text-emerald-50">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-emerald-900/70 shrink-0">
        <Link href={isManager ? '/dashboard' : '/bookings'} className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm">
            <Sprout className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight">
            <p className="font-bold text-sm tracking-tight text-white">AgriTech</p>
            <p className="text-[11px] text-emerald-300/80">Dharti Agri Rentals</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;
          const showBadge = item.href === '/maintenance' && alertCount > 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-100/80 hover:bg-[#183623] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">{item.label}</span>
              {showBadge && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-400 text-amber-950">
                  {alertCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="p-3 border-t border-emerald-900/70 shrink-0">
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#15301f]">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-xs font-bold text-emerald-200 shrink-0">
            {user?.name?.slice(0, 2).toUpperCase() || 'DA'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-emerald-300/80 capitalize truncate">{user?.role}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="p-1.5 rounded-lg text-emerald-200/80 hover:text-white hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f5f7f5]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full shadow-xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 h-16 bg-white/90 backdrop-blur border-b border-slate-200/80 flex items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
              <span>Dharti Agri Rentals · Indore Region</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isManager && alertCount > 0 && (
              <Link
                href="/maintenance"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                {alertCount} Reschedule Alert{alertCount === 1 ? '' : 's'}
              </Link>
            )}
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 capitalize">
              {user?.role}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
