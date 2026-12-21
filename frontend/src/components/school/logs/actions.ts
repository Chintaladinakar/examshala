/**
 * Readable names for the `SchoolLog.actionType` values the backend writes, and
 * what the row's `entityId` points at. Anything unknown falls back to a
 * prettified version of the raw key.
 */
const ACTIONS: Record<string, { label: string; entity: string }> = {
  attendance_marked: { label: 'Attendance marked', entity: 'Class' },
  attendance_updated: { label: 'Attendance corrected', entity: 'Class' },
  assignment_created: { label: 'Assignment set', entity: 'Assignment' },
  assignment_updated: { label: 'Assignment edited', entity: 'Assignment' },
  assignment_deleted: { label: 'Assignment deleted', entity: 'Assignment' },
  submission_reviewed: { label: 'Submission graded', entity: 'Submission' },
  feedback_added: { label: 'Feedback added', entity: 'Assignment' },
  material_uploaded: { label: 'Material shared', entity: 'Material' },
  announcement_created: { label: 'Announcement written', entity: 'Announcement' },
  announcement_published: { label: 'Announcement published', entity: 'Announcement' },
  class_created: { label: 'Class created', entity: 'Class' },
  class_deleted: { label: 'Class deleted', entity: 'Class' },
  class_assignments_updated: { label: 'Class roster changed', entity: 'Class' },
  department_created: { label: 'Department created', entity: 'Department' },
  department_updated: { label: 'Department renamed', entity: 'Department' },
  department_deleted: { label: 'Department deleted', entity: 'Department' },
  subject_created: { label: 'Subject created', entity: 'Subject' },
  subject_updated: { label: 'Subject updated', entity: 'Subject' },
  subject_deleted: { label: 'Subject deleted', entity: 'Subject' },
  student_created: { label: 'Student added', entity: 'Student' },
  teacher_created: { label: 'Teacher added', entity: 'Teacher' },
  teacher_profile_updated: { label: 'Teacher profile updated', entity: 'Teacher' },
  teacher_classes_updated: { label: 'Teacher assignments changed', entity: 'Teacher' },
  workspace_updated: { label: 'Workspace settings changed', entity: 'Workspace' },
};

function prettify(value: string): string {
  const s = value.replace(/[_-]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function actionLabel(actionType: string): string {
  return ACTIONS[actionType]?.label ?? prettify(actionType);
}

export function entityLabel(actionType: string): string {
  return ACTIONS[actionType]?.entity ?? 'Record';
}
