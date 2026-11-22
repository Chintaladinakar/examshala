/** Shapes returned by `/api/messages/*` (backend/src/controllers/messages.controller.ts). */

export type MessageUser = { id: string; name: string; role?: string };

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  attachmentUrl?: string | null;
  createdAt: string;
  Sender?: MessageUser | null;
};

export type Conversation = {
  conversationId: string;
  otherUser?: MessageUser | null;
  lastMessage: ChatMessage | null;
  lastMessageAt: string | null;
  unreadCount: number;
};

export type Contact = { id: string; name: string; role: string; email: string };

export function roleLabel(role?: string | null): string {
  if (!role) return '';
  const value = role.toLowerCase();
  if (value === 'teacher' || value === 'tutor') return 'Teacher';
  if (value === 'principal') return 'Principal';
  if (value === 'student') return 'Student';
  if (value === 'parent') return 'Parent';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
