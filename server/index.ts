import express from 'express';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { Server } from 'socket.io';
import 'dotenv/config';

export function realtime(origin: string, secret: string) {
  if (!origin || !secret || new URL(origin).origin !== origin)
    throw Error('Configure WEB_ORIGIN and REALTIME_SECRET');
  const app = express(),
    server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin },
    allowRequest: (req, done) => done(null, req.headers.origin === origin),
  });
  const tickets = new Map<string, string>();
  app.get('/health', (_, res) => {
    res.json({ status: 'healthy' });
  });
  app.use(express.json({ limit: '4kb' }));
  app.post(['/ticket', '/notify'], (req, res) => {
    if (req.get('authorization') !== 'Bearer ' + secret) {
      res.sendStatus(403);
      return;
    }
    const user = req.body?.user;
    if (typeof user !== 'string' || !user) {
      res.sendStatus(400);
      return;
    }
    if (req.path === '/ticket') {
      const ticket = randomUUID();
      tickets.set(ticket, user);
      setTimeout(() => tickets.delete(ticket), 15000).unref();
      res.set('Cache-Control', 'no-store').json({ ticket });
    } else {
      io.to('user:' + user).emit('refresh');
      res.sendStatus(202);
    }
  });
  io.use((socket, next) => {
    const ticket = socket.handshake.auth.ticket;
    const user = tickets.get(ticket);
    if (!user) return next(Error('Sign in again'));
    tickets.delete(ticket);
    socket.data.user = user;
    next();
  });
  io.on('connection', (socket) => {
    socket.join('user:' + socket.data.user);
    // No browser-controlled room names, events or chat payloads.
  });
  return { server, io };
}
if (require.main === module) {
  const origin =
    process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '');
  realtime(origin, process.env.REALTIME_SECRET || '').server.listen(Number(process.env.PORT || 3001));
}
