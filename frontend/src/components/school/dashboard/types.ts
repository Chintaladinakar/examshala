/**
 * Shapes returned by `GET /api/tutor/dashboard`, which proxies
 * `GET /api/school/dashboard` (backend `getTutorDashboard`). The payload is
 * scoped by role and mode on the server: a principal in principal mode gets the
 * whole workspace, a teacher (or a principal teaching) gets only their classes.
 */

export type DashboardClass = {
  id: string;
  className: string;
  subject: string;
  /** "HH:mm" */
  startTime: string;
  /** "HH:mm" */
  endTime: string;
};

export type DashboardAnnouncement = {
  id: string;
  title: string;
  message: string;
  /** The backend stores the author's name in `actionUrl` on announcement rows. */
  actionUrl: string | null;
  createdAt: string;
};

export type PendingGradingRow = {
  id: string;
  name: string;
  type: string;
  class: string;
  pendingCount: number;
};

export type ActivityRow = {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  actor: string;
};

export type AttendanceSummary = { present: number; absent: number; late: number };

export type PerformanceOverview = {
  averageScore: number | null;
  passPercentage: number | null;
  topClass: string | null;
  weakestClass: string | null;
  subjectPerformanceTrend: { subject: string; score: number }[];
  classAverageScores: { className: string; average: number | null }[];
};

export type WorkspaceOverview = {
  totalTeachers: number;
  totalStudents: number;
  totalClasses: number;
  activeExams: number;
};

export type TeacherActivityRow = {
  id: string;
  teacherName: string;
  classesAssigned: number;
  examsCreated: number;
  assignmentsCreated?: number;
};

export type DashboardData = {
  stats: {
    assignedClasses: number;
    assignedStudents: number;
    totalAssignments: number;
    pendingGrading: number;
  };
  pendingGradingList: PendingGradingRow[];
  upcomingClasses: DashboardClass[];
  announcements: DashboardAnnouncement[];
  attendanceSummary: AttendanceSummary;
  assignmentAnalytics: { total: number; submitted: number; pending: number; overdue: number };
  performanceOverview: PerformanceOverview;
  recentActivityFeed: ActivityRow[];
  workspaceOverview: WorkspaceOverview | null;
  teacherActivitySummary: TeacherActivityRow[] | null;
};
