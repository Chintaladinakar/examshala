/** A row of `GET /api/logs` (workspace audit trail, principal only). */
export type LogRow = {
  id: string;
  actionType: string;
  entityId: string;
  timestamp: string;
  role: string;
  userId?: string;
  User?: { id: string; name: string; role: string; email: string } | null;
};
