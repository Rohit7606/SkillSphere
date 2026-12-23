export const socketUrl =
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  (process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:3001' : '');
