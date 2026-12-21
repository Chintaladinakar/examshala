import { z } from 'zod';

// uploadedFiles are `UploadedFile` ids, not URLs: the client uploads real bytes to
// `POST /api/uploads` (with `purpose=submission`) and sends back the ids it was given.
// `resolveSubmissionFiles` in assignments.controller.ts then checks each one belongs to
// this workspace and was uploaded by this same student, so nothing client-supplied is
// persisted as the record of what was handed in. Shaped like an id here so an abusive
// payload is refused before it reaches the database.
const uploadedFiles = z.array(z.string().min(1).max(64)).max(10).optional();

export const submitAssignmentSchema = z.object({
  assignmentId: z.string().min(1),
  textSubmission: z.string().max(20_000).optional().nullable(),
  uploadedFiles,
});

export const editSubmissionSchema = z.object({
  textSubmission: z.string().max(20_000).optional().nullable(),
  uploadedFiles,
});
