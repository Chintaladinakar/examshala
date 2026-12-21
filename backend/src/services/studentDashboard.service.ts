import prisma from '../lib/prisma';

export const getDashboardAggregatedData = async (studentId: string, workspaceIdContext?: string) => {
  // Fetch basic profile
  const user = await prisma.user.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, email: true },
  });

  if (!user) throw new Error('Student not found');

  // Pending work (actionable notifications)
  const notificationsParams: any = { userId: studentId, isRead: false };
  if (workspaceIdContext) {
    notificationsParams.workspaceId = workspaceIdContext;
  }
  
  const rawNotifications = await prisma.notification.findMany({
    where: notificationsParams,
    orderBy: { createdAt: 'desc' },
  });

  // Group notifications by type
  const groupedNotifications = rawNotifications.reduce((acc: any, notif) => {
    if (!acc[notif.type]) acc[notif.type] = [];
    acc[notif.type].push(notif);
    return acc;
  }, {});

  // Overall Progress
  const attemptParams: any = { studentId: studentId, status: 'evaluated' };
  if (workspaceIdContext) {
    attemptParams.Assignment = { workspaceId: workspaceIdContext };
  }

  const evaluatedAttempts = await prisma.assessmentAttempt.findMany({
    where: attemptParams,
    include: { Result: true },
  });

  const totalExamsTaken = evaluatedAttempts.length;
  const averageScore = evaluatedAttempts.reduce((acc, a) => acc + (a.Result?.score || 0), 0) / (totalExamsTaken || 1);

  // Upcoming Exams
  const upcomingExamsParams: any = { 
    attempts: { none: { studentId: studentId } },
    isReady: true 
  };
  
  if (workspaceIdContext) {
    upcomingExamsParams.workspaceId = workspaceIdContext;
  } else {
    upcomingExamsParams.Workspace = {
      memberships: {
        some: { userId: studentId }
      }
    };
  }

  const upcomingExams = await prisma.assessmentAssignment.findMany({
    where: upcomingExamsParams,
    take: 5,
    orderBy: { assignedAt: 'desc' },
    include: { Test: { select: { title: true, duration: true } } }
  });

  // Recent results
  const recentResults = await prisma.assessmentAttempt.findMany({
    where: { ...attemptParams },
    take: 5,
    orderBy: { submittedAt: 'desc' },
    include: { 
      Result: true,
      Assignment: { include: { Test: { select: { title: true } } } }
    }
  });

  // linked parent count
  const linkedParentsCount = await prisma.parentStudentLink.count({
    where: { studentId: studentId, status: 'active' }
  });

  // Fetch workspaces student is member of
  const memberships = await prisma.workspaceMembership.findMany({
    where: { userId: studentId },
    include: { Workspace: { select: { id: true, name: true } } }
  });
  const workspaces = memberships.map(m => m.Workspace);

  let activeWorkspaceName = 'Student Portal';
  if (workspaceIdContext) {
    const ws = await prisma.workspace.findUnique({
      where: { id: workspaceIdContext },
      select: { name: true }
    });
    if (ws) {
      activeWorkspaceName = ws.name;
    }
  } else if (workspaces.length > 0) {
    activeWorkspaceName = workspaces[0].name;
  }

  return {
    profile: user,
    workspaceName: activeWorkspaceName,
    activeWorkspaceId: workspaceIdContext || (workspaces[0]?.id || null),
    workspaces,
    stats: {
      totalExamsTaken,
      averageScore: Number(averageScore.toFixed(2)),
      linkedParentCount: linkedParentsCount,
    },
    upcomingExams: upcomingExams.map(ex => ({
      id: ex.id,
      title: ex.Test.title,
      duration: ex.Test.duration,
      assignedBy: ex.assignedByName,
      assignedType: ex.assignedByType,
      assignedAt: ex.assignedAt,
      startWindow: ex.scheduleWindowStart
    })),
    recentResults: recentResults.map(r => ({
      id: r.id,
      title: r.Assignment?.Test?.title || 'Unknown Exam',
      score: r.Result?.score,
      maxScore: r.Result?.maxScore,
      submittedAt: r.submittedAt
    })),
    pendingWork: {
      groupedNotifications
    }
  };
};

export const getScheduleAggregatedData = async (studentId: string, workspaceIdContext?: string) => {
  const now = new Date();

  // 1. Fetch Exams (Assessment Assignments)
  const upcomingExamsParams: any = { 
    isReady: true 
  };
  
  if (workspaceIdContext) {
    upcomingExamsParams.workspaceId = workspaceIdContext;
  } else {
    upcomingExamsParams.Workspace = {
      memberships: {
        some: { userId: studentId }
      }
    };
  }

  const exams = await prisma.assessmentAssignment.findMany({
    where: upcomingExamsParams,
    orderBy: { assignedAt: 'desc' },
    include: {
      Test: { select: { title: true, duration: true } },
      attempts: {
        where: { studentId },
        include: { Result: true }
      }
    }
  });

  const examEvents = exams.map(ex => {
    const attempt = ex.attempts[0];
    const start = ex.scheduleWindowStart;
    const end = ex.scheduleWindowEnd;
    
    let status = 'Upcoming';
    if (attempt) {
      status = (attempt.status === 'submitted' || attempt.status === 'evaluated') ? 'Completed' : 'Live';
    } else if (end && now > new Date(end)) {
      status = 'Missed';
    } else if (start && now < new Date(start)) {
      status = 'Upcoming';
    } else if (start && end && now >= new Date(start) && now <= new Date(end)) {
      status = 'Live';
    } else {
      status = 'Upcoming'; // fallback
    }

    const duration = ex.Test.duration || 60;
    const startWindow = start || ex.assignedAt;
    const endWindow = end || new Date(new Date(startWindow).getTime() + duration * 60 * 1000);

    return {
      id: `exam-${ex.id}`,
      title: ex.Test.title,
      type: 'Exam',
      dateTime: startWindow,
      endDateTime: endWindow,
      duration,
      status,
      metadata: {
        assignedBy: ex.assignedByName,
        assignedType: ex.assignedByType,
        joinUrl: `/studentdashboard/exams`,
      }
    };
  });

  // 2. Fetch Assignments (School Assignments)
  const studentClasses = await prisma.classStudent.findMany({
    where: { studentId },
    select: { classId: true },
  });
  const classIds = studentClasses.map(c => c.classId);

  const assignments = await prisma.assignment.findMany({
    where: {
      OR: [
        { classId: { in: classIds } },
        { studentId },
      ],
    },
    include: {
      submissions: {
        where: { studentId },
      },
      Creator: {
        select: { name: true },
      },
    },
    orderBy: { dueDate: 'asc' },
  });

  const assignmentEvents = assignments.map(a => {
    const submission = a.submissions[0];
    const isOverdue = now > new Date(a.dueDate);
    
    let status = 'Upcoming';
    if (submission) {
      status = 'Completed';
    } else if (isOverdue) {
      status = 'Missed';
    } else {
      status = 'Upcoming';
    }

    return {
      id: `assignment-${a.id}`,
      title: a.title,
      type: 'Assignment',
      dateTime: a.dueDate,
      endDateTime: new Date(new Date(a.dueDate).getTime() + 60 * 60 * 1000), // 1 hour duration
      duration: 60,
      status,
      metadata: {
        subject: a.subject || 'General',
        teacherName: a.Creator?.name || 'Teacher',
        marks: a.marks || 100,
        joinUrl: `/studentdashboard/assignments/${a.id}`,
      }
    };
  });

  // Live class sessions used to be invented here: a hardcoded weekly timetable
  // was turned into "Live Interactive Session" events, each carrying the same
  // placeholder join link (https://meet.google.com/abc-defg-hij). The product has
  // no live-session feature and no such data, so nothing is generated. Real
  // scheduled periods live in TimetableSlot and are served by the timetable API.

  // Combine and sort chronologically
  const allEvents = [...examEvents, ...assignmentEvents];
  allEvents.sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());

  // Aggregate stats
  const upcomingExamsCount = examEvents.filter(e => e.status === 'Upcoming' || e.status === 'Live').length;
  const pendingAssignmentsCount = assignmentEvents.filter(e => e.status === 'Upcoming').length;

  return {
    events: allEvents,
    stats: {
      upcomingExamsCount,
      pendingAssignmentsCount
    }
  };
};

export const getAttendanceAggregatedData = async (
  studentId: string,
  workspaceIdContext?: string,
  filters?: { classId?: string; from?: string; to?: string }
) => {
  const classWhere: any = { students: { some: { studentId } } };
  if (workspaceIdContext) classWhere.workspaceId = workspaceIdContext;
  if (filters?.classId) classWhere.id = filters.classId;

  const classes = await prisma.class.findMany({
    where: classWhere,
    select: { id: true, name: true },
  });
  const classIds = classes.map((c) => c.id);

  const attendanceWhere: any = { studentId, classId: { in: classIds } };
  if (filters?.from || filters?.to) {
    attendanceWhere.date = {};
    if (filters.from) attendanceWhere.date.gte = new Date(filters.from);
    if (filters.to) attendanceWhere.date.lte = new Date(filters.to);
  }

  const records = await prisma.attendance.findMany({
    where: attendanceWhere,
    orderBy: { date: 'desc' },
    include: { Class: { select: { id: true, name: true } } },
  });

  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  // A late student attended. The teacher and principal screens have always
  // counted 'late' as attending (see school.controller.ts and
  // scheduler.service.ts); counting only 'present' here meant a student saw a
  // lower attendance rate than their own school did.
  const attended = (status: string) => status === 'present' || status === 'late';

  const byClass = classIds.map((classId) => {
    const classRecords = records.filter((r) => r.classId === classId);
    const presentCount = classRecords.filter((r) => attended(r.status)).length;
    const total = classRecords.length;
    return {
      classId,
      className: classMap.get(classId) || '',
      total,
      presentCount,
      absentCount: total - presentCount,
      attendanceRate: total ? Math.round((presentCount / total) * 1000) / 10 : null,
    };
  });

  const totalRecords = records.length;
  const totalPresent = records.filter((r) => attended(r.status)).length;

  return {
    overallAttendanceRate: totalRecords ? Math.round((totalPresent / totalRecords) * 1000) / 10 : null,
    totalRecords,
    totalPresent,
    totalAbsent: totalRecords - totalPresent,
    byClass,
    records: records.map((r) => ({
      id: r.id,
      date: r.date,
      status: r.status,
      classId: r.classId,
      className: r.Class.name,
    })),
  };
};

