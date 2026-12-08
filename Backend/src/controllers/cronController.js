import { expireUnpaidOrders } from '../services/payments/index.js';
import { runSlaReminders } from '../services/sla.js';
import { expireBoosts } from './boostController.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function cronAuth(req, _res, next) {
  const secret = req.headers['x-cron-secret'] || req.query.secret;
  if (!env.cronSecret || secret !== env.cronSecret) {
    throw ApiError.unauthorized('Invalid cron secret');
  }
  next();
}

export async function runAll(_req, res) {
  const [payments, sla, boosts] = await Promise.all([
    expireUnpaidOrders().catch((e) => ({ error: e.message })),
    runSlaReminders().catch((e) => ({ error: e.message })),
    expireBoosts().catch((e) => ({ error: e.message })),
  ]);
  res.json({
    ok: true,
    at: new Date().toISOString(),
    payments,
    sla,
    boosts,
  });
}

export async function runPayments(_req, res) {
  const n = await expireUnpaidOrders();
  res.json({ ok: true, checked: n });
}

export async function runSla(_req, res) {
  const n = await runSlaReminders();
  res.json({ ok: true, reminders: n });
}

export async function runBoosts(_req, res) {
  const n = await expireBoosts();
  res.json({ ok: true, expired: n });
}
