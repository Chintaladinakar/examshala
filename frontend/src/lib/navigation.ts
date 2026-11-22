import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  FolderOpen,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Library,
  Mail,
  Megaphone,
  MessageSquare,
  Settings,
  Shield,
  Trophy,
  User,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

/**
 * Single source of truth for navigation across every role.
 * URLs are contracts: they match existing routes and must not change here
 * without moving the page directory as well.
 */

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match the current pathname exactly instead of by prefix. */
  exact?: boolean;
  /** Optional short hint shown as a tooltip when the sidebar is collapsed to icons. */
  hint?: string;
};

export type NavGroup = {
  title?: string;
  items: NavItem[];
};

export type SchoolMode = 'principal' | 'teacher';

/* -------------------------------------------------------------------------- */
/* School (principal + teacher)                                                */
/* -------------------------------------------------------------------------- */

export function schoolNav(role: string, mode: SchoolMode | null | undefined): NavGroup[] {
  const isPrincipal = role.toLowerCase() === 'principal';
  const principalMode = isPrincipal && (mode ?? 'principal') === 'principal';

  if (principalMode) {
    return [
      {
        items: [{ href: '/principledashboard', label: 'Dashboard', icon: LayoutDashboard, exact: true }],
      },
      {
        title: 'People',
        items: [
          { href: '/principal/students', label: 'Students', icon: Users },
          { href: '/principal/teachers', label: 'Teachers', icon: GraduationCap },
          { href: '/principal/join-requests', label: 'Admission requests', icon: UserCheck },
          { href: '/classes', label: 'Classes', icon: Building2 },
          { href: '/principal/departments', label: 'Departments', icon: Library },
          { href: '/principal/subjects', label: 'Subjects', icon: BookOpen },
        ],
      },
      {
        title: 'Academics',
        items: [
          { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
          { href: '/principal/timetable', label: 'Timetable', icon: Clock },
          { href: '/calendar', label: 'Calendar', icon: CalendarDays },
          { href: '/principal/leave', label: 'Leave', icon: CalendarOff },
          { href: '/materials', label: 'Study materials', icon: FolderOpen },
        ],
      },
      {
        title: 'Assessment',
        items: [
          { href: '/principal/exams', label: 'Exams', icon: FileText },
          { href: '/principal/question-bank', label: 'Question bank', icon: ClipboardList },
          { href: '/principal/ongoing-assessments', label: 'Ongoing assessments', icon: ClipboardCheck },
          { href: '/principal/results', label: 'Results', icon: Trophy },
          { href: '/reports', label: 'Reports', icon: BarChart3 },
        ],
      },
      {
        title: 'Communication',
        items: [
          { href: '/principal/announcements', label: 'Announcements', icon: Megaphone },
          { href: '/messages', label: 'Messages', icon: MessageSquare },
        ],
      },
      {
        title: 'Workspace',
        items: [
          { href: '/logs', label: 'Activity log', icon: Activity },
          { href: '/principal/settings', label: 'Settings', icon: Settings },
        ],
      },
    ];
  }

  return [
    {
      items: [{ href: '/tutordashboard', label: 'Dashboard', icon: LayoutDashboard, exact: true }],
    },
    {
      title: 'People',
      items: [
        { href: '/students', label: 'Students', icon: Users },
        { href: '/classes', label: 'Classes', icon: Building2 },
      ],
    },
    {
      title: 'Academics',
      items: [
        { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
        { href: '/assignments', label: 'Assignments', icon: ClipboardList },
        { href: '/materials', label: 'Study materials', icon: FolderOpen },
        { href: '/calendar', label: 'Calendar', icon: CalendarDays },
        { href: '/leave', label: 'Leave', icon: CalendarOff },
      ],
    },
    {
      title: 'Assessment',
      items: [
        { href: '/exams', label: 'Exams', icon: FileText },
        { href: '/question-bank', label: 'Question bank', icon: ClipboardList },
        { href: '/results', label: 'Results', icon: Trophy },
        { href: '/reports', label: 'Reports', icon: BarChart3 },
      ],
    },
    {
      title: 'Communication',
      items: [{ href: '/messages', label: 'Messages', icon: MessageSquare }],
    },
    {
      title: 'Account',
      items: [
        { href: '/profile', label: 'Profile', icon: User },
        { href: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];
}

/* -------------------------------------------------------------------------- */
/* Student                                                                     */
/* -------------------------------------------------------------------------- */

export const studentNav: NavGroup[] = [
  {
    items: [{ href: '/studentdashboard', label: 'Dashboard', icon: LayoutDashboard, exact: true }],
  },
  {
    title: 'Learning',
    items: [
      { href: '/studentdashboard/exams', label: 'Exams', icon: FileText },
      { href: '/studentdashboard/assignments', label: 'Assignments', icon: ClipboardList },
      { href: '/studentdashboard/results', label: 'Results', icon: Trophy },
      { href: '/studentdashboard/subjects', label: 'Subjects', icon: BookOpen },
      { href: '/studentdashboard/materials', label: 'Study materials', icon: FolderOpen },
      { href: '/studentdashboard/leaderboard', label: 'Leaderboard', icon: BarChart3 },
    ],
  },
  {
    title: 'Schedule',
    items: [
      { href: '/studentdashboard/timetable', label: 'Timetable', icon: Clock },
      { href: '/studentdashboard/schedule', label: 'Exam schedule', icon: CalendarDays },
      { href: '/studentdashboard/calendar', label: 'Calendar', icon: CalendarDays },
      { href: '/studentdashboard/attendance', label: 'Attendance', icon: CalendarCheck },
    ],
  },
  {
    title: 'Communication',
    items: [
      { href: '/studentdashboard/announcements', label: 'Announcements', icon: Megaphone },
      { href: '/studentdashboard/messages', label: 'Messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Account',
    items: [
      { href: '/studentdashboard/profile', label: 'Profile', icon: User },
      { href: '/studentdashboard/settings', label: 'Settings', icon: Settings },
    ],
  },
];

/** The four destinations that fit a phone's bottom bar. */
export const studentMobileNav: NavItem[] = [
  { href: '/studentdashboard', label: 'Home', icon: LayoutDashboard, exact: true },
  { href: '/studentdashboard/exams', label: 'Exams', icon: FileText },
  { href: '/studentdashboard/results', label: 'Results', icon: Trophy },
  { href: '/studentdashboard/timetable', label: 'Timetable', icon: Clock },
];

/* -------------------------------------------------------------------------- */
/* Platform admin                                                              */
/* -------------------------------------------------------------------------- */

export const adminNav: NavGroup[] = [
  {
    items: [{ href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true }],
  },
  {
    title: 'Platform',
    items: [
      { href: '/admin/users', label: 'Users', icon: Users },
      { href: '/admin/workspaces', label: 'Workspaces', icon: Building2 },
      { href: '/admin/workspace-requests', label: 'Workspace requests', icon: Inbox },
      { href: '/admin/invites', label: 'Invitations', icon: Mail },
      { href: '/admin/workspace-invitations', label: 'Workspace invitations', icon: Mail },
    ],
  },
  {
    title: 'Security',
    items: [{ href: '/admin/logs', label: 'Audit log', icon: Shield }],
  },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Finds the active item across all groups, used for the header title and document title. */
export function findActiveNavItem(pathname: string, groups: NavGroup[]): NavItem | undefined {
  let best: NavItem | undefined;
  for (const group of groups) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item)) {
        if (!best || item.href.length > best.href.length) best = item;
      }
    }
  }
  return best;
}
