'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Search,
  Globe,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  Sparkles,
  Kanban,
  FileText,
  Send,
  BarChart3,
  FolderOpen,
  Plug,
  UserCog,
  UserCircle,
  Settings,
  ShieldAlert,
  Menu,
  X,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { ThemeToggle } from './ui/ThemeToggle';
import { Badge } from './ui/Card';
import { DottedGlobeBackground } from './DottedGlobeBackground';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/products', label: 'Products & Services', icon: Package },
  { href: '/discovery', label: 'Buyer Discovery', icon: Search },
  { href: '/api-export', label: 'API Export', icon: Globe },
  { href: '/manual-export', label: 'Manual Export', icon: FileSpreadsheet },
  { href: '/buyers', label: 'Buyer Database', icon: Users },
  { href: '/verification', label: 'Email Verification', icon: ShieldCheck },
  { href: '/ai-classification', label: 'AI Classification', icon: Sparkles },
  { href: '/pipeline', label: 'CRM Pipeline', icon: Kanban },
  { href: '/templates', label: 'Email Templates', icon: FileText },
  { href: '/campaigns', label: 'Campaigns', icon: Send },
  { href: '/campaign-reports', label: 'Campaign Reports', icon: BarChart3 },
  { href: '/files', label: 'File Manager', icon: FolderOpen },
  { href: '/integrations', label: 'Integrations', icon: Plug },
  { href: '/team', label: 'Team Management', icon: UserCog },
  { href: '/profile', label: 'My Profile', icon: UserCircle },
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/admin', label: 'Admin Dashboard', icon: ShieldAlert },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading Global Buyer Finder AI...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full rounded-xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Session Required</h1>
          <p className="text-sm text-muted-foreground mt-2">
            Sign in to access your organization&apos;s Global Buyer Finder AI workspace.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/login')}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => router.push('/register')}
              className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent"
            >
              Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex bg-background text-foreground">
      <DottedGlobeBackground scale={0.38} opacityClass="opacity-35 dark:opacity-45" />
      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r bg-card/95 backdrop-blur-sm transition-all duration-200 lg:static lg:z-10',
          collapsed ? 'w-16' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-3">
          <Link href="/dashboard" className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm">
              GB
            </div>
            {!collapsed && (
              <span className="font-semibold text-sm truncate">Global Buyer Finder</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded p-1.5 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t p-3">
          {!collapsed && (
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              className="mb-2 block rounded-lg bg-muted/60 p-2.5 hover:bg-accent transition-colors"
            >
              <p className="text-xs font-semibold truncate">{user.name}</p>
              <p className="text-[11px] text-muted-foreground truncate">{user.organizationName}</p>
              <Badge variant="info" className="mt-1.5 text-[10px]">
                {user.role.replace('_', ' ')}
              </Badge>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-muted-foreground hover:bg-accent"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold truncate">{title}</h1>
              {subtitle && (
                <p className="hidden sm:block text-xs text-muted-foreground truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {user.demoModeEnabled && (
              <Badge variant="warning" className="hidden md:inline-flex">
                Demo Mode Active (Fictional Sample Data)
              </Badge>
            )}
            {actions}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label={`Account menu for ${user.name}`}
                onClick={() => setUserMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 rounded-lg border bg-card px-2.5 py-1 text-xs font-medium hover:bg-accent min-h-[34px]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
                  {user.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden md:inline max-w-[130px] truncate">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="User account options"
                  className="absolute right-0 mt-2 w-60 rounded-xl border bg-card p-1.5 shadow-xl z-50"
                >
                  <div className="border-b px-3 py-2 mb-1">
                    <p className="text-xs font-semibold truncate">{user.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                    <p className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5 capitalize">
                      {user.role.replace('_', ' ')} • {user.organizationName}
                    </p>
                  </div>
                  <Link
                    role="menuitem"
                    href="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    <UserCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    My Profile
                  </Link>
                  <Link
                    role="menuitem"
                    href="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Organization Settings
                  </Link>
                  <div className="my-1 border-t" />
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Logout / Sign Out
                  </button>
                </div>
              )}
            </div>
            <ThemeToggle />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
