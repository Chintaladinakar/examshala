'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Building2,
  Check,
  ChevronsUpDown,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { BrandMark } from '@/components/shell/brand';
import { NotificationBell } from '@/components/shell/notification-bell';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { findActiveNavItem, isNavItemActive, type NavGroup, type NavItem } from '@/lib/navigation';
import { initialsFor, signOutEverywhere } from '@/lib/client-auth';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export type ShellUser = {
  name: string;
  email?: string | null;
  roleLabel: string;
};

export type ShellWorkspace = {
  id: string;
  name: string;
  role?: string;
};

export type AppShellProps = {
  /** Where the brand mark links to. */
  homeHref: string;
  nav: NavGroup[];
  /** `null` renders a loading skeleton for the account areas. */
  user: ShellUser | null;
  workspace?: {
    current?: ShellWorkspace | null;
    all?: ShellWorkspace[];
    onSwitch?: (id: string) => Promise<void> | void;
  };
  /** Principals only: toggle between principal and teacher capabilities. */
  modeSwitch?: {
    mode: 'principal' | 'teacher';
    onSwitch: (mode: 'principal' | 'teacher') => Promise<void> | void;
  };
  profileHref?: string;
  settingsHref?: string;
  /** Search box in the header; omit to hide. */
  search?: {
    placeholder: string;
    onSubmit: (query: string) => void;
  };
  /** Phone-only bottom bar (used by the student shell). */
  mobileNav?: NavItem[];
  /** Extra header actions rendered before the bell. */
  headerActions?: React.ReactNode;
  children: React.ReactNode;
};

/* -------------------------------------------------------------------------- */
/* Shell                                                                       */
/* -------------------------------------------------------------------------- */

export function AppShell(props: AppShellProps) {
  return (
    <SidebarProvider defaultOpen>
      <ShellSidebar {...props} />
      <SidebarInset className="min-w-0">
        <ShellHeader {...props} />
        <div
          className={cn(
            'mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8',
            props.mobileNav && 'pb-24 md:pb-8'
          )}
        >
          {props.children}
        </div>
        {props.mobileNav && <MobileBottomNav items={props.mobileNav} />}
      </SidebarInset>
    </SidebarProvider>
  );
}

/* -------------------------------------------------------------------------- */
/* Sidebar                                                                     */
/* -------------------------------------------------------------------------- */

function ShellSidebar({ homeHref, nav, user, workspace, modeSwitch, profileHref, settingsHref }: AppShellProps) {
  const pathname = usePathname();
  const { setOpenMobile, isMobile, state } = useSidebar();

  // Close the drawer after navigating on a phone.
  React.useEffect(() => {
    if (isMobile) setOpenMobile(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const collapsed = state === 'collapsed';

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="gap-2 p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="EDUsphere" className="data-[state=open]:bg-sidebar-accent">
              <Link href={homeHref}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background text-foreground">
                  <BrandMark size={18} />
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold tracking-[-0.01em]">EDUsphere</span>
                  {/*
                    The workspace's name, or nothing. It used to fall back to the literal
                    word "Workspace", which read as a label for a thing that isn't there:
                    the platform admin shell passes no workspace at all (it spans every
                    institution), so its sidebar announced "Workspace" under the brand.
                  */}
                  {workspace?.current?.name ? (
                    <span className="truncate text-xs text-muted-foreground">{workspace.current.name}</span>
                  ) : null}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {workspace && (workspace.all?.length ?? 0) > 1 && !collapsed && (
          <WorkspaceSwitcher current={workspace.current} all={workspace.all ?? []} onSwitch={workspace.onSwitch} />
        )}
      </SidebarHeader>

      <SidebarContent className="gap-0">
        {
          // The navigation is static for a given role, so it renders straight
          // away rather than waiting behind a skeleton for the profile to load.
          // It also avoids SidebarMenuSkeleton, whose placeholder widths come
          // from Math.random() and so differ between the server render and the
          // client, which produced a hydration mismatch on every admin screen.
          nav.map((group, gi) => (
            <SidebarGroup key={group.title ?? `group-${gi}`} className={cn(gi === 0 && 'pt-1')}>
              {group.title && <SidebarGroupLabel>{group.title}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const active = isNavItemActive(pathname, item);
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                          <Link href={item.href} aria-current={active ? 'page' : undefined}>
                            <item.icon className={cn('size-4', active ? 'text-foreground' : 'text-muted-foreground')} />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))
        }
      </SidebarContent>

      <SidebarFooter className="p-2">
        {modeSwitch && !collapsed && (
          <ModeSwitch mode={modeSwitch.mode} onSwitch={modeSwitch.onSwitch} />
        )}
        <UserMenu user={user} profileHref={profileHref} settingsHref={settingsHref} modeSwitch={modeSwitch} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/* -------------------------------------------------------------------------- */
/* Workspace switcher                                                          */
/* -------------------------------------------------------------------------- */

function WorkspaceSwitcher({
  current,
  all,
  onSwitch,
}: {
  current?: ShellWorkspace | null;
  all: ShellWorkspace[];
  onSwitch?: (id: string) => Promise<void> | void;
}) {
  const [busy, setBusy] = React.useState(false);

  async function choose(id: string) {
    if (!onSwitch || id === current?.id) return;
    try {
      setBusy(true);
      await onSwitch(id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="h-8 w-full justify-between gap-2 px-2.5 font-normal"
          aria-label="Switch workspace"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Building2 className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate text-xs">{current?.name ?? 'Choose workspace'}</span>
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[232px]">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Your workspaces</DropdownMenuLabel>
        {all.map((w) => {
          const active = w.id === current?.id;
          return (
            <DropdownMenuItem key={w.id} onSelect={() => choose(w.id)} className="justify-between gap-2">
              <span className="truncate">{w.name}</span>
              {active && <Check className="size-3.5" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* -------------------------------------------------------------------------- */
/* Principal <-> teacher mode                                                  */
/* -------------------------------------------------------------------------- */

function ModeSwitch({
  mode,
  onSwitch,
}: {
  mode: 'principal' | 'teacher';
  onSwitch: (mode: 'principal' | 'teacher') => Promise<void> | void;
}) {
  const [busy, setBusy] = React.useState(false);
  const next = mode === 'principal' ? 'teacher' : 'principal';

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={busy}
      className="h-8 w-full justify-start gap-2 px-2.5 font-normal"
      onClick={async () => {
        try {
          setBusy(true);
          await onSwitch(next);
        } finally {
          setBusy(false);
        }
      }}
    >
      <ArrowLeftRight className="size-3.5 text-muted-foreground" />
      <span className="truncate text-xs">{next === 'teacher' ? 'Switch to teaching' : 'Back to principal view'}</span>
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/* User menu                                                                   */
/* -------------------------------------------------------------------------- */

function UserMenu({
  user,
  profileHref,
  settingsHref,
  modeSwitch,
}: {
  user: ShellUser | null;
  profileHref?: string;
  settingsHref?: string;
  modeSwitch?: AppShellProps['modeSwitch'];
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const isDark = mounted ? resolvedTheme === 'dark' : true;

  if (!user) {
    return (
      <div className="flex items-center gap-2 p-2">
        <Skeleton className="size-8 rounded-md" />
        <div className="flex-1 space-y-1.5 group-data-[collapsible=icon]:hidden">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
    );
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/*
              No `tooltip` here: SidebarMenuButton would wrap this in a Radix
              Tooltip, and a Tooltip nested inside a DropdownMenuTrigger
              generates a different useId on the server than on the client,
              producing a hydration mismatch on every screen that uses the
              shell. The account name is already rendered inside the button.
            */}
            {/*
              An explicit, stable `id`. Radix otherwise names this trigger with `useId`,
              whose value encodes the element's position in the React tree — and the
              sidebar renders a different subtree once `useIsMobile()` resolves
              (`components/ui/sidebar.tsx`, the `if (isMobile)` branch). When that
              resolution lands mid-hydration, the trigger sits at a different position on
              the client than the server rendered it at, the two ids disagree, and React
              reports a hydration mismatch. Measured at roughly 2 loads in 70 before this,
              on every shell. Naming it ourselves takes the id out of the race, and keeps
              the menu's aria wiring pointing at the same element in both renders.
            */}
            <SidebarMenuButton
              id="app-shell-account-trigger"
              size="lg"
              className="data-[state=open]:bg-sidebar-accent"
              aria-label={`Account: ${user.name}`}
            >
              <Avatar className="size-8 rounded-md">
                <AvatarFallback className="rounded-md text-xs">{initialsFor(user.name)}</AvatarFallback>
              </Avatar>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{user.roleLabel}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-[248px]">
            <DropdownMenuLabel className="font-normal">
              <div className="grid leading-tight">
                <span className="truncate text-sm font-medium">{user.name}</span>
                {user.email && <span className="truncate text-xs text-muted-foreground">{user.email}</span>}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {profileHref && (
              <DropdownMenuItem asChild>
                <Link href={profileHref}>
                  <User className="size-4" />
                  Profile
                </Link>
              </DropdownMenuItem>
            )}
            {settingsHref && (
              <DropdownMenuItem asChild>
                <Link href={settingsHref}>
                  <Settings className="size-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setTheme(isDark ? 'light' : 'dark')}>
              {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {isDark ? 'Light theme' : 'Dark theme'}
            </DropdownMenuItem>
            {modeSwitch && (
              <DropdownMenuItem
                onSelect={() => modeSwitch.onSwitch(modeSwitch.mode === 'principal' ? 'teacher' : 'principal')}
              >
                <ArrowLeftRight className="size-4" />
                {modeSwitch.mode === 'principal' ? 'Switch to teaching' : 'Back to principal view'}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={async () => {
                const to = await signOutEverywhere();
                router.push(to);
                router.refresh();
              }}
            >
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/* -------------------------------------------------------------------------- */
/* Header                                                                      */
/* -------------------------------------------------------------------------- */

function ShellHeader({ nav, search, headerActions, user }: AppShellProps) {
  const pathname = usePathname();
  const active = findActiveNavItem(pathname, nav);
  const [query, setQuery] = React.useState('');

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 !h-4" />
      <div className="min-w-0 flex-1">
        {active && <span className="block truncate text-sm font-medium">{active.label}</span>}
      </div>

      {search && (
        <form
          role="search"
          className="relative hidden w-56 sm:block md:w-72"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            if (q) search.onSubmit(q);
          }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={search.placeholder}
            className="h-8 pl-8 pr-10 text-sm"
            aria-label={search.placeholder}
          />
          <Kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 md:inline-flex">↵</Kbd>
        </form>
      )}

      <div className="flex items-center gap-0.5">
        {headerActions}
        {user && <NotificationBell />}
        <ThemeToggle />
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Mobile bottom bar                                                           */
/* -------------------------------------------------------------------------- */

function MobileBottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const active = isNavItemActive(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium outline-none transition-colors focus-visible:bg-accent',
                  active ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                <item.icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
