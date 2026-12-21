import * as React from 'react';
import { StatusBadge } from '@/components/app/status-badge';

/** One row of the shared `Invite` table, as `/api/admin/workspace-invitations` returns it. */
export type InviteRow = {
  id: string;
  email: string;
  name: string | null;
  userId: string | null;
  accountStatus: string | null;
  role: string | null;
  workspaceId: string | null;
  workspaceName: string | null;
  /** `PENDING` older than seven days is reported as `EXPIRED`. */
  status: string;
  /** The status exactly as stored, which says which flow created the row. */
  rawStatus: string;
  createdAt: string;
};

/** A request to join a workspace, waiting on that workspace's principal. */
export function isAdmissionRequest(invite: Pick<InviteRow, 'rawStatus'>): boolean {
  return (invite.rawStatus || '').toUpperCase() === 'PENDING_APPROVAL';
}

/** An invitation sent by a platform administrator. */
export function isPlatformInvitation(invite: Pick<InviteRow, 'rawStatus'>): boolean {
  const s = (invite.rawStatus || '').toUpperCase();
  return s === 'PENDING' || s === 'ACCEPTED';
}

export const INVITE_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Invited' },
  { value: 'PENDING_APPROVAL', label: 'Awaiting approval' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'EXPIRED', label: 'Expired' },
];

/**
 * The label does the explaining: an invitation waits on the person, an admission
 * request waits on the workspace's principal.
 */
export function InviteStatusBadge({ status }: { status: string }) {
  const s = (status || '').toUpperCase();
  if (s === 'PENDING_APPROVAL') {
    return (
      <StatusBadge tone="warning" status="pending">
        Awaiting approval
      </StatusBadge>
    );
  }
  if (s === 'PENDING') {
    return <StatusBadge status="invited" />;
  }
  return <StatusBadge status={s.toLowerCase()} />;
}
