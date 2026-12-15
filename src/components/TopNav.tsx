import { useState } from 'react';
import {
  ChevronDown,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AuthUser } from '@shared/types';
import { Button } from '@/components/ui/primitives';
import { cn, getInitials } from '@/lib/utils';

export type AppPage = 'dashboard' | 'statement' | 'admin';

interface TopNavProps {
  user: AuthUser;
  isDemo: boolean;
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export function TopNav({
  user,
  isDemo,
  activePage,
  onNavigate,
  onOpenChangePassword,
  onLogout,
}: TopNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const navItems: Array<{ id: AppPage; label: string; icon: typeof LayoutDashboard }> =
    user.role === 'admin'
      ? [{ id: 'admin', label: 'Admin Portal', icon: ShieldCheck }]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'statement', label: 'Marks Statement', icon: FileText },
        ];

  const handleSelectPage = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      {isDemo && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          Interactive Demo Mode — Showing fictional sample data (DEMO001). Sign in with your KITS credentials to view real marks.
        </div>
      )}
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => handleSelectPage(user.role === 'admin' ? 'admin' : 'dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg p-1 -ml-1 cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-semibold tracking-tight text-slate-900">
                KITS Result Desk
              </span>
              <span className="block text-[11px] text-slate-500 leading-tight">
                Your marks. One place.
              </span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPage(item.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer',
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm hover:bg-slate-50 transition-colors cursor-pointer"
              aria-expanded={profileMenuOpen}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                {getInitials(user.fullName)}
              </span>
              <div className="text-left">
                <span className="block max-w-[160px] truncate text-xs font-semibold text-slate-900">
                  {user.fullName}
                </span>
                <span className="block font-mono-tabular text-[11px] text-slate-500">
                  {user.role === 'admin' ? 'Administrator' : user.rollNumber}
                </span>
              </div>
              <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>

            {profileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setProfileMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">{user.fullName}</p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {user.role === 'admin' ? 'Role: Admin' : `Roll: ${user.rollNumber}`}
                    </p>
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenChangePassword();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      Change Password
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onLogout();
                    }}
                    className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    {isDemo ? 'Exit Demo Mode' : 'Sign Out'}
                  </button>
                </div>
              </>
            )}
          </div>

          <Button variant="outline" size="sm" onClick={onLogout} className="gap-1.5">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isDemo ? 'Exit Demo' : 'Logout'}</span>
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden space-y-2">
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
              {getInitials(user.fullName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
              <p className="font-mono-tabular text-xs text-slate-500">
                {user.role === 'admin' ? 'Administrator' : user.rollNumber}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPage(item.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer',
                    isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-2 space-y-1">
            {!isDemo && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenChangePassword();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
                Change Password
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {isDemo ? 'Exit Demo Mode' : 'Sign Out'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
