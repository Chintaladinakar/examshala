import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { MessagesScreen } from '@/components/student/messages/MessagesScreen';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function StudentMessagesPage() {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) redirect('/signin');

  return <MessagesScreen />;
}
