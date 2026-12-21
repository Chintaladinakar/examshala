/** Shapes returned by `/api/messages/*`. Shared with the student messaging screen. */

export type Contact = { id: string; name: string; role: string; email: string };

export type ConversationPeer = { id: string; name: string; role: string };

export type ConversationSummary = {
  conversationId: string;
  /** Absent when the other participant's account was removed. */
  otherUser?: ConversationPeer | null;
  lastMessage: { id: string; body: string; createdAt: string; senderId: string } | null;
  lastMessageAt: string;
  unreadCount: number;
};

export type Message = {
  id: string;
  body: string;
  createdAt: string;
  attachmentUrl?: string | null;
  Sender: { id: string; name: string };
};
