import { requireSession } from '@/lib/auth';
import { canSessionObserveEvent, subscribeToViewingChanges } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const session = auth.session;
  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const safeClose = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        if (cleanup) cleanup();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      const sendChunk = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          safeClose();
        }
      };

      sendChunk(`event: connected\ndata: ${JSON.stringify({ ok: true, role: session.role })}\n\n`);

      cleanup = await subscribeToViewingChanges((event) => {
        if (!canSessionObserveEvent(session, event)) return;
        sendChunk(`event: viewing_change\ndata: ${JSON.stringify(event)}\n\n`);
      });

      heartbeat = setInterval(() => {
        sendChunk(': keepalive\n\n');
      }, 20_000);

      request.signal.addEventListener('abort', safeClose);
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
