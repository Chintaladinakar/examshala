import { redirect } from 'next/navigation';

/**
 * /workspace/request-status and /workspace/status were two copies of the same
 * screen. The screen lives at /workspace/status; this URL keeps working.
 */
export default function WorkspaceRequestStatusPage() {
  redirect('/workspace/status');
}
