import http from 'http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { expireUnpaidOrders } from './services/payments/index.js';
import { runSlaReminders } from './services/sla.js';
import { expireBoosts } from './controllers/boostController.js';
import { attachChat } from './realtime/chat.js';

async function start() {
  try {
    if (env.sentryDsn) {
      console.log('SENTRY_DSN set — wire @sentry/node in production deploy if you want error reporting');
    }
    await connectDB();
    const server = http.createServer(app);
    attachChat(server);
    server.listen(env.port, '0.0.0.0', () => {
      console.log(`HeepHomes API running on http://0.0.0.0:${env.port} (socket.io chat on)`);
    });

    const sweep = () =>
      expireUnpaidOrders()
        .then((n) => n && console.log(`Payment sweep: checked ${n} unpaid order(s)`))
        .catch((err) => console.error('Payment sweep failed:', err.message));
    sweep();
    setInterval(sweep, 2 * 60 * 1000);

    const sla = () =>
      runSlaReminders()
        .then((n) => n && console.log(`SLA reminders sent: ${n}`))
        .catch((err) => console.error('SLA sweep failed:', err.message));
    sla();
    setInterval(sla, 15 * 60 * 1000);

    const boosts = () =>
      expireBoosts()
        .then((n) => n && console.log(`Expired boosts: ${n}`))
        .catch((err) => console.error('Boost expiry failed:', err.message));
    boosts();
    setInterval(boosts, 30 * 60 * 1000);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();
