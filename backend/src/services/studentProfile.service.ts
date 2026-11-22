import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { validatePassword } from '../lib/password-policy';

export const getStudentProfile = async (studentId: string, workspaceIdContext?: string) => {
  const user = await prisma.user.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, email: true },
  });

  if (!user) {
    // A missing user is a real error, not something to paper over. This used to
    // return an invented profile ("R-101", "+1 234-567-8900", "Parent User"),
    // which a student then saw as their own details.
    throw { status: 404, code: 'USER_NOT_FOUND', message: 'Student not found' };
  }

  // Active class of the student
  const classStudent = await prisma.classStudent.findFirst({
    where: { studentId },
    include: { Class: true }
  });

  // Workspace Profile
  let workspaceId = workspaceIdContext;
  if (!workspaceId) {
    const membership = await prisma.workspaceMembership.findFirst({
      where: { userId: studentId }
    });
    workspaceId = membership?.workspaceId;
  }

  let workspaceProfile = null;
  if (workspaceId) {
    workspaceProfile = await prisma.studentWorkspaceProfile.findUnique({
      where: {
        userId_workspaceId: {
          userId: studentId,
          workspaceId
        }
      }
    });

    if (!workspaceProfile) {
      workspaceProfile = await prisma.studentWorkspaceProfile.create({
        data: {
          userId: studentId,
          workspaceId,
          metadata: {}
        }
      });
    }
  }

  if (!workspaceProfile) {
    workspaceProfile = await prisma.studentWorkspaceProfile.findFirst({
      where: { userId: studentId }
    });
  }

  const totalAssessmentsAttempted = await prisma.assessmentAttempt.count({
    where: { studentId }
  });

  const metadata = (workspaceProfile?.metadata as any) || {};

  // Anything the school has not recorded stays null, so the client can say
  // "Not set". These fields previously fell back to invented sample values that
  // were indistinguishable from the student's own data.
  return {
    studentId: user.id,
    fullName: user.name,
    rollNumber: metadata.rollNumber ?? null,
    className: classStudent?.Class?.name ?? metadata.className ?? null,
    section: metadata.section ?? null,
    academicYear: metadata.academicYear ?? null,
    email: user.email,
    mobileNumber: metadata.mobileNumber ?? null,
    parentName: metadata.parentName ?? null,
    parentMobile: metadata.parentMobile ?? null,
    profilePhoto: metadata.profilePhoto ?? null,
    totalAssessmentsAttempted
  };
};

export const getStudentSettings = async (studentId: string, workspaceIdContext?: string) => {
  let workspaceId = workspaceIdContext;
  if (!workspaceId) {
    const membership = await prisma.workspaceMembership.findFirst({
      where: { userId: studentId }
    });
    workspaceId = membership?.workspaceId;
  }

  let workspaceProfile = null;
  if (workspaceId) {
    workspaceProfile = await prisma.studentWorkspaceProfile.findUnique({
      where: {
        userId_workspaceId: {
          userId: studentId,
          workspaceId
        }
      }
    });
  }

  if (!workspaceProfile) {
    workspaceProfile = await prisma.studentWorkspaceProfile.findFirst({
      where: { userId: studentId }
    });
  }

  const metadata = (workspaceProfile?.metadata as any) || {};

  return {
    assessmentNotifications: metadata.assessmentNotifications ?? true,
    assignmentNotifications: metadata.assignmentNotifications ?? true,
    announcementNotifications: metadata.announcementNotifications ?? true
  };
};

export const updateNotificationSettings = async (studentId: string, workspaceIdContext: string | undefined, body: any) => {
  let workspaceId = workspaceIdContext;
  if (!workspaceId) {
    const membership = await prisma.workspaceMembership.findFirst({
      where: { userId: studentId }
    });
    workspaceId = membership?.workspaceId;
  }

  if (!workspaceId) throw new Error('Workspace context not found');

  const existingProfile = await prisma.studentWorkspaceProfile.findUnique({
    where: {
      userId_workspaceId: {
        userId: studentId,
        workspaceId
      }
    }
  });

  const existingMetadata = (existingProfile?.metadata as any) || {};
  const updatedMetadata = {
    ...existingMetadata,
    assessmentNotifications: body.assessmentNotifications ?? existingMetadata.assessmentNotifications ?? true,
    assignmentNotifications: body.assignmentNotifications ?? existingMetadata.assignmentNotifications ?? true,
    announcementNotifications: body.announcementNotifications ?? existingMetadata.announcementNotifications ?? true
  };

  const workspaceProfile = await prisma.studentWorkspaceProfile.upsert({
    where: {
      userId_workspaceId: {
        userId: studentId,
        workspaceId
      }
    },
    update: {
      metadata: updatedMetadata
    },
    create: {
      userId: studentId,
      workspaceId,
      metadata: updatedMetadata
    }
  });

  return workspaceProfile.metadata;
};

/** Accepted image types and the largest decoded size a stored photo may reach. */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_BYTES = 1024 * 1024; // 1 MB decoded

/**
 * Validates an incoming profile photo. It is stored as a data URL, so without
 * this any string at all could be written into the profile and served back to
 * other users as an image source.
 */
function assertValidPhotoDataUrl(value: string): void {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(value.trim());
  if (!match) {
    throw { status: 400, code: 'INVALID_IMAGE', message: 'The photo must be a base64 image.' };
  }
  const [, mime, base64] = match;
  if (!PHOTO_TYPES.includes(mime.toLowerCase())) {
    throw { status: 415, code: 'UNSUPPORTED_IMAGE', message: 'Use a JPG, PNG or WebP image.' };
  }
  // 4 base64 characters encode 3 bytes.
  const bytes = Math.floor((base64.length * 3) / 4);
  if (bytes > PHOTO_MAX_BYTES) {
    throw { status: 413, code: 'IMAGE_TOO_LARGE', message: 'That image is too large. Use one under 1 MB.' };
  }
}

export const updateProfilePhoto = async (studentId: string, workspaceIdContext: string | undefined, profilePhoto: string) => {
  assertValidPhotoDataUrl(profilePhoto);
  let workspaceId = workspaceIdContext;
  if (!workspaceId) {
    const membership = await prisma.workspaceMembership.findFirst({
      where: { userId: studentId }
    });
    workspaceId = membership?.workspaceId;
  }

  if (!workspaceId) throw new Error('Workspace context not found');

  const existingProfile = await prisma.studentWorkspaceProfile.findUnique({
    where: {
      userId_workspaceId: {
        userId: studentId,
        workspaceId
      }
    }
  });

  const existingMetadata = (existingProfile?.metadata as any) || {};
  const updatedMetadata = {
    ...existingMetadata,
    profilePhoto
  };

  const workspaceProfile = await prisma.studentWorkspaceProfile.upsert({
    where: {
      userId_workspaceId: {
        userId: studentId,
        workspaceId
      }
    },
    update: {
      metadata: updatedMetadata
    },
    create: {
      userId: studentId,
      workspaceId,
      metadata: updatedMetadata
    }
  });

  return workspaceProfile.metadata;
};

export const changePassword = async (studentId: string, currentPassword: string, newPassword: string) => {
  const user = await prisma.user.findUnique({
    where: { id: studentId }
  });

  if (!user) throw new Error('Student not found');

  if (user.passwordHash) {
    const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isPasswordValid) throw new Error('Incorrect current password');
  }

  const pwCheck = validatePassword(newPassword);
  if (!pwCheck.valid) {
    throw new Error(pwCheck.message);
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.user.update({
    where: { id: studentId },
    data: { passwordHash }
  });

  return { success: true };
};

export const updateProfileInfo = async (studentId: string, workspaceIdContext: string | undefined, body: any) => {
  const { fullName, email, mobileNumber } = body;

  await prisma.user.update({
    where: { id: studentId },
    data: {
      name: fullName,
      email
    }
  });

  let workspaceId = workspaceIdContext;
  if (!workspaceId) {
    const membership = await prisma.workspaceMembership.findFirst({
      where: { userId: studentId }
    });
    workspaceId = membership?.workspaceId;
  }

  if (workspaceId) {
    const existingProfile = await prisma.studentWorkspaceProfile.findUnique({
      where: {
        userId_workspaceId: {
          userId: studentId,
          workspaceId
        }
      }
    });

    const existingMetadata = (existingProfile?.metadata as any) || {};
    const updatedMetadata = {
      ...existingMetadata,
      mobileNumber
    };

    await prisma.studentWorkspaceProfile.upsert({
      where: {
        userId_workspaceId: {
          userId: studentId,
          workspaceId
        }
      },
      update: {
        metadata: updatedMetadata
      },
      create: {
        userId: studentId,
        workspaceId,
        metadata: updatedMetadata
      }
    });
  }

  return { success: true };
};
