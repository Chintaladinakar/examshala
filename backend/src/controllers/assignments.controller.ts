import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { createNotification } from '../services/notification.service';
import { resolveStoragePath } from '../lib/storage';

/**
 * Resolve the attachments on a submission.
 *
 * `uploadedFiles` used to be written straight from the request body, so whatever strings
 * the client sent became the record of what was handed in: an arbitrary URL, or another
 * student's file id. An attachment now only counts when it names a real `UploadedFile`
 * that belongs to this workspace and that this same student uploaded, which is what
 * `POST /api/uploads` records at upload time. The stored value is the id, never a
 * client-supplied path, and `streamSubmissionFile` is the only thing that serves it.
 */
async function resolveSubmissionFiles(
  studentId: string,
  ids: unknown
): Promise<{ ok: true; ids: string[] } | { ok: false; message: string }> {
  if (ids === undefined || ids === null) return { ok: true, ids: [] };
  if (!Array.isArray(ids)) return { ok: false, message: 'uploadedFiles must be a list of uploaded file ids.' };
  if (ids.length === 0) return { ok: true, ids: [] };
  if (ids.length > 10) return { ok: false, message: 'A submission can carry at most 10 files.' };

  const wanted = ids.map((v) => String(v));
  if (wanted.some((v) => !v)) return { ok: false, message: 'uploadedFiles must be a list of uploaded file ids.' };

  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { workspaceId: true } });
  if (!student?.workspaceId) return { ok: false, message: 'Workspace mapping not found.' };

  const unique = [...new Set(wanted)];
  const found = await prisma.uploadedFile.findMany({
    where: { id: { in: unique }, workspaceId: student.workspaceId, uploadedByUserId: studentId },
    select: { id: true },
  });
  if (found.length !== unique.length) {
    return {
      ok: false,
      message: 'One of those files could not be found. Upload the file again and retry.',
    };
  }
  return { ok: true, ids: unique };
}

export const getAssignments = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;

    const { subject, status, search, sortBy } = req.query;

    // 1. Fetch classes the student is in
    const studentClasses = await prisma.classStudent.findMany({
      where: { studentId },
      select: { classId: true },
    });
    const classIds = studentClasses.map(c => c.classId);

    // 2. Build the where clause
    const whereClause: any = {
      OR: [
        { classId: { in: classIds } },
        { studentId },
      ],
    };

    if (subject) {
      whereClause.subject = { equals: subject as string, mode: 'insensitive' };
    }

    if (search) {
      whereClause.title = { contains: search as string, mode: 'insensitive' };
    }

    // 3. Sorting options
    let orderBy: any = { createdAt: 'desc' };
    if (sortBy === 'dueDate') {
      orderBy = { dueDate: 'asc' };
    } else if (sortBy === 'subject') {
      orderBy = { subject: 'asc' };
    }

    // 4. Fetch assignments and their submissions
    const [assignments, total]: [any[], number] = await Promise.all([
      prisma.assignment.findMany({
        where: whereClause,
        include: {
          submissions: {
            where: { studentId },
          },
          Creator: {
            select: { name: true },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.assignment.count({ where: whereClause }),
    ]);

    // 5. Enhance status dynamically based on submissions and current time
    const enhancedAssignments = assignments.map(a => {
      const submission = a.submissions[0];
      const now = new Date();
      const isOverdue = now > new Date(a.dueDate);
      
      let computedStatus = 'Pending';
      if (submission) {
        // Graded means *this* submission was marked. It used to test the
        // assignment's total marks, so every assignment worth any marks
        // reported as graded the moment it was handed in.
        if (submission.marksObtained !== null || submission.reviewedAt) {
          computedStatus = 'Graded';
        } else {
          computedStatus = new Date(submission.submittedAt) > new Date(a.dueDate) ? 'Late' : 'Submitted';
        }
      } else if (isOverdue) {
        computedStatus = 'Late'; // Overdue maps to Late status color
      }

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        subject: a.subject || 'General',
        dueDate: a.dueDate,
        attachments: a.attachments,
        marks: a.marks,
        teacherName: a.Creator?.name || 'Teacher',
        status: computedStatus,
        submission: submission ? {
          id: submission.id,
          textSubmission: submission.textSubmission,
          uploadedFiles: submission.uploadedFiles,
          submittedAt: submission.submittedAt,
        } : null,
      };
    });

    // 6. Apply status filter in-memory to respect the dynamic status check
    let filteredAssignments = enhancedAssignments;
    if (status) {
      filteredAssignments = enhancedAssignments.filter(a => a.status.toLowerCase() === (status as string).toLowerCase());
    }

    res.json({
      success: true,
      data: filteredAssignments,
      pagination: {
        total: total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAssignmentDetails = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentId = req.user!.userId;
    const { id } = req.params;

    const assignment: any = await prisma.assignment.findUnique({
      where: { id: id as string },
      include: {
        submissions: {
          where: { studentId },
        },
        Creator: {
          select: { name: true },
        },
      },
    });

    if (!assignment) {
      res.status(404).json({ success: false, message: 'Assignment not found.' });
      return;
    }

    const submission = assignment.submissions[0];
    const now = new Date();
    const isOverdue = now > new Date(assignment.dueDate);
    
    let computedStatus = 'Pending';
    if (submission) {
      // As above: the student's own mark decides this, not the paper's total.
      if (submission.marksObtained !== null || submission.reviewedAt) {
        computedStatus = 'Graded';
      } else {
        computedStatus = new Date(submission.submittedAt) > new Date(assignment.dueDate) ? 'Late' : 'Submitted';
      }
    } else if (isOverdue) {
      computedStatus = 'Late';
    }

    res.json({
      success: true,
      data: {
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        subject: assignment.subject || 'General',
        dueDate: assignment.dueDate,
        attachments: assignment.attachments,
        marks: assignment.marks,
        teacherName: assignment.Creator?.name || 'Teacher',
        status: computedStatus,
        submission: submission ? {
          id: submission.id,
          textSubmission: submission.textSubmission,
          uploadedFiles: submission.uploadedFiles,
          submittedAt: submission.submittedAt,
        } : null,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getStats = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentId = req.user!.userId;

    const studentClasses: any[] = await prisma.classStudent.findMany({
      where: { studentId },
      select: { classId: true },
    });
    const classIds = studentClasses.map(c => c.classId);

    const assignments: any[] = await prisma.assignment.findMany({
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
      },
    });

    const now = new Date();
    let pending = 0;
    let submitted = 0;
    let overdue = 0;
    let upcoming = 0;

    assignments.forEach(a => {
      const isSub = a.submissions.length > 0;
      const isPast = now > new Date(a.dueDate);
      const isWithinWeek = !isPast && (new Date(a.dueDate).getTime() - now.getTime()) <= 7 * 24 * 60 * 60 * 1000;

      if (isSub) {
        submitted++;
      } else if (isPast) {
        overdue++;
      } else {
        pending++;
        if (isWithinWeek) {
          upcoming++;
        }
      }
    });

    res.json({
      success: true,
      data: {
        pending,
        submitted,
        overdue,
        upcoming,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const submitAssignment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentId = req.user!.userId;
    const { assignmentId, textSubmission, uploadedFiles } = req.body;

    if (!assignmentId) {
      res.status(400).json({ success: false, message: 'assignmentId is required.' });
      return;
    }

    const assignment: any = await prisma.assignment.findUnique({
      where: { id: assignmentId as string },
    });

    if (!assignment) {
      res.status(404).json({ success: false, message: 'Assignment not found.' });
      return;
    }

    // Prevent submission after deadline
    if (new Date() > new Date(assignment.dueDate)) {
      res.status(400).json({ success: false, message: 'Cannot submit after the deadline.' });
      return;
    }

    // Check if submission already exists
    const existing: any = await prisma.assignmentSubmission.findFirst({
      where: { assignmentId: assignmentId as string, studentId },
    });

    if (existing) {
      res.status(400).json({ success: false, message: 'Assignment already submitted. Use PUT to edit submission.' });
      return;
    }

    const files = await resolveSubmissionFiles(studentId, uploadedFiles);
    if (!files.ok) {
      res.status(400).json({ success: false, code: 'BAD_ATTACHMENT', message: files.message });
      return;
    }

    const submission = await prisma.assignmentSubmission.create({
      data: {
        assignmentId,
        studentId,
        textSubmission,
        uploadedFiles: files.ids,
        fileUrl: files.ids[0] ?? '',
      },
    });

    const student = await prisma.user.findUnique({ where: { id: studentId }, select: { name: true, workspaceId: true } });
    const classroom = await prisma.class.findUnique({ where: { id: assignment.classId }, select: { workspaceId: true } });
    const teacherLinks = await prisma.classTeacher.findMany({ where: { classId: assignment.classId }, select: { teacherId: true } });
    const notifyIds = new Set([assignment.createdByUserId, ...teacherLinks.map((t) => t.teacherId)]);
    for (const teacherId of notifyIds) {
      await createNotification({
        userId: teacherId,
        workspaceId: classroom?.workspaceId,
        type: 'assignment_submitted',
        title: 'Assignment submitted',
        message: `${student?.name || 'A student'} submitted "${assignment.title}"`,
        actionUrl: '/assignments',
      });
    }

    res.status(201).json({ success: true, data: submission });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Serve one file attached to one submission.
 *
 * The material file route cannot stand in for this: it resolves a `Material` for the
 * file and refuses a student when there is none, which is every submission. The rule
 * here is narrower than "anyone in the workspace" on purpose — handed-in work is only
 * for the student who wrote it and the staff who mark it:
 *
 * - the student who made the submission, and nobody else's,
 * - a teacher assigned to the class the assignment was set for,
 * - a principal of that workspace, who oversees every class in it.
 *
 * A teacher of a different class gets a 404, the same as a stranger, so one teacher
 * cannot read another class's submissions by walking ids.
 */
export const streamSubmissionFile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const viewer = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, role: true, workspaceId: true },
    });
    if (!viewer || !viewer.workspaceId) {
      res.status(400).json({ success: false, code: 'MISSING_WORKSPACE', message: 'Workspace mapping not found.' });
      return;
    }

    const { id, fileId } = req.params;
    const submission = await prisma.assignmentSubmission.findUnique({
      where: { id: id as string },
      select: { studentId: true, uploadedFiles: true, Assignment: { select: { classId: true } } },
    });
    const notFound = () => res.status(404).json({ success: false, message: 'File not found.' });
    if (!submission) {
      notFound();
      return;
    }

    // The file must actually be attached to this submission: without this, any id in the
    // workspace could be read through a submission the caller is allowed to see.
    if (!submission.uploadedFiles.includes(String(fileId))) {
      notFound();
      return;
    }

    const role = viewer.role.toLowerCase();
    let allowed = submission.studentId === viewer.id;
    if (!allowed && ['principal', 'org_admin'].includes(role)) {
      const cls = await prisma.class.findFirst({
        where: { id: submission.Assignment.classId, workspaceId: viewer.workspaceId },
        select: { id: true },
      });
      allowed = Boolean(cls);
    }
    if (!allowed && ['teacher', 'tutor'].includes(role)) {
      const link = await prisma.classTeacher.findFirst({
        where: { classId: submission.Assignment.classId, teacherId: viewer.id },
        select: { id: true },
      });
      allowed = Boolean(link);
    }
    if (!allowed) {
      notFound();
      return;
    }

    const file = await prisma.uploadedFile.findFirst({
      where: { id: String(fileId), workspaceId: viewer.workspaceId },
    });
    if (!file) {
      notFound();
      return;
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalName)}"`);
    res.sendFile(resolveStoragePath(file.storageKey), (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ success: false, message: 'File not found on disk.' });
      }
    });
  } catch (error: any) {
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
};

export const editSubmission = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentId = req.user!.userId;
    const { id } = req.params; // Submission ID
    const { textSubmission, uploadedFiles } = req.body;

    const submission: any = await prisma.assignmentSubmission.findUnique({
      where: { id: id as string },
      include: { Assignment: true },
    });

    if (!submission) {
      res.status(404).json({ success: false, message: 'Submission not found.' });
      return;
    }

    if (submission.studentId !== studentId) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    // Prevent edit after deadline
    if (new Date() > new Date(submission.Assignment.dueDate)) {
      res.status(400).json({ success: false, message: 'Cannot edit submission after the deadline.' });
      return;
    }

    // A marked submission is a record of what was graded. Replacing its text
    // after a teacher has scored it leaves the mark attached to work that no
    // longer exists, so the deadline alone is not enough of a guard.
    if (submission.reviewedAt || submission.marksObtained !== null) {
      res.status(400).json({
        success: false,
        code: 'ALREADY_GRADED',
        message: 'This work has already been marked, so it can no longer be changed.',
      });
      return;
    }

    const files = await resolveSubmissionFiles(studentId, uploadedFiles);
    if (!files.ok) {
      res.status(400).json({ success: false, code: 'BAD_ATTACHMENT', message: files.message });
      return;
    }

    const updated: any = await prisma.assignmentSubmission.update({
      where: { id: id as string },
      data: {
        textSubmission,
        uploadedFiles: files.ids,
        fileUrl: files.ids[0] ?? '',
      },
    });

    res.json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
