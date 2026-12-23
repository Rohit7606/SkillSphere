import { io } from 'socket.io-client';
import { socketUrl } from './socket-url';
export function subscribe(refresh: () => void, online?: (state: boolean) => void) {
  if (!socketUrl) return;
  const socket = io(socketUrl, {
    auth: async (done) => {
      try {
        const res = await fetch('/api/ticket', { method: 'POST' });
        done(res.ok ? await res.json() : {});
      } catch {
        done({});
      }
    },
  });
  let timer: ReturnType<typeof setTimeout>;
  socket.on('connect', () => {
    clearTimeout(timer);
    online?.(true);
    refresh();
  });
  socket.on('refresh', refresh);
  socket.on('disconnect', () => online?.(false));
  socket.on('connect_error', () => {
    online?.(false);
    if (!socket.active) timer = setTimeout(() => socket.connect(), 10000);
  });
  return () => {
    clearTimeout(timer);
    socket.removeAllListeners();
    socket.disconnect();
  };
}
