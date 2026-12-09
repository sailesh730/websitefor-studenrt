import { createFileRoute } from '@tanstack/react-router';
import { ChatPage } from '../components/study/study-tools';
import { pageHead } from '../lib/study-config';

export const Route = createFileRoute('/chat/$documentId')({
  head: () => pageHead('AI chat', 'Ask questions grounded in your own study documents.'),
  component: ChatRoute,
});

function ChatRoute() {
  const { documentId } = Route.useParams();
  return <ChatPage routeDocumentId={documentId} />;
}
