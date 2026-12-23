import { socketUrl } from './socket-url';
export async function publish(action: 'ticket' | 'notify', user: string) {
  const key = process.env.REALTIME_SECRET;
  if (!socketUrl || !key) return;
  try {
    const res = await fetch(socketUrl + '/' + action, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user }),
      signal: AbortSignal.timeout(2000),
    });
    if (action === 'ticket' && res.ok) return (await res.json()).ticket;
  } catch {
    return;
  }
}
