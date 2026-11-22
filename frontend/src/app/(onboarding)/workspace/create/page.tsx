import { redirect } from 'next/navigation';

/**
 * /workspace/create and /workspace/request were two copies of the same form.
 * The form lives at /workspace/request; this URL keeps working.
 */
export default function WorkspaceCreatePage() {
  redirect('/workspace/request');
}
