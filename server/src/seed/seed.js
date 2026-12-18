/* eslint-disable no-console */
/**
 * Seeds demo users and a realistic incident history.
 *   npm run seed            -> wipes OpsPilot collections and reloads demo data
 *
 * Demo logins (also listed in README):
 *   admin@opspilot.dev    / Admin@1234
 *   priya@opspilot.dev    / Engineer@123
 *   rahul@opspilot.dev    / Engineer@123
 *   sneha@opspilot.dev    / Engineer@123
 */
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { User, Incident, Comment, ActivityLog } = require('../models');
const { computeSlaDueAt, HOUR_MS } = require('../services/sla');

const MIN = 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms);

const USERS = [
  { key: 'admin', name: 'Aarav Admin', email: 'admin@opspilot.dev', password: 'Admin@1234', role: 'admin' },
  { key: 'priya', name: 'Priya Sharma', email: 'priya@opspilot.dev', password: 'Engineer@123', role: 'engineer' },
  { key: 'rahul', name: 'Rahul Verma', email: 'rahul@opspilot.dev', password: 'Engineer@123', role: 'engineer' },
  { key: 'sneha', name: 'Sneha Kulkarni', email: 'sneha@opspilot.dev', password: 'Engineer@123', role: 'engineer' },
];

// age = how long ago it was reported; resolveAfter = minutes from report to resolution.
const INCIDENTS = [
  {
    title: 'Checkout API returning 502 for 30% of requests',
    description: 'Spike of 502s from the checkout service behind the ALB starting 14:05. Customers cannot complete payment.',
    severity: 'critical', service: 'checkout-api', status: 'closed', reporter: 'priya', assignee: 'rahul',
    age: 50 * HOUR_MS, resolveAfter: 48,
    rootCause: 'New deployment lowered the container memory limit to 256Mi; pods were OOMKilled under peak load, so the target group had too few healthy targets.',
    resolution: 'Rolled back the deployment, restored memory limit to 512Mi, and added a memory-usage alert at 80% of limit.',
    comments: [['rahul', 'Seeing OOMKilled in pod events right after the 14:00 rollout.'], ['admin', 'Rollback approved, go ahead.']],
  },
  {
    title: 'Primary Postgres disk usage at 95%',
    description: 'Disk alarm on orders-db primary. WAL directory growing quickly; replica lag increasing.',
    severity: 'high', service: 'orders-db', status: 'resolved', reporter: 'sneha', assignee: 'sneha',
    age: 30 * HOUR_MS, resolveAfter: 190,
    rootCause: 'A stale logical replication slot from a decommissioned analytics consumer prevented WAL cleanup.',
    resolution: 'Dropped the unused replication slot, WAL was recycled, and added a check for inactive slots to the DB runbook.',
    comments: [['sneha', 'pg_replication_slots shows analytics_slot inactive for 9 days.']],
  },
  {
    title: 'Login page slow (p95 > 4s) after CDN change',
    description: 'Users report the login page takes several seconds to load. Started after the CDN cache rule update.',
    severity: 'medium', service: 'web-frontend', status: 'resolved', reporter: 'rahul', assignee: 'priya',
    age: 72 * HOUR_MS, resolveAfter: 30 * 60, // resolved after 30h -> SLA (24h) breached
    rootCause: 'The new CDN rule marked static JS bundles as no-cache, so every request went to origin.',
    resolution: 'Restored cache-control for hashed static assets (1 year, immutable) and purged the CDN.',
    comments: [],
  },
  {
    title: 'Nightly backup job failed for billing service',
    description: 'CronJob billing-backup exited with code 1 at 02:00. No backup uploaded to S3 for last night.',
    severity: 'low', service: 'billing', status: 'resolved', reporter: 'admin', assignee: 'rahul',
    age: 5 * 24 * HOUR_MS, resolveAfter: 6 * 60,
    rootCause: 'The IAM role used by the backup job lost s3:PutObject after a policy cleanup.',
    resolution: 'Re-added s3:PutObject on the backup bucket prefix to the role and re-ran the job manually.',
    comments: [],
  },
  {
    title: 'Elevated 5xx on payments webhook endpoint',
    description: 'Payment provider is retrying webhooks; our endpoint returns 500 intermittently since this morning.',
    severity: 'critical', service: 'payments', status: 'investigating', reporter: 'priya', assignee: 'priya',
    age: 3 * HOUR_MS, // past the 1h SLA -> breached
    comments: [['priya', 'Errors correlate with requests over 1MB; checking body size limit.']],
  },
  {
    title: 'Kafka consumer lag growing on notifications topic',
    description: 'Lag on notifications-consumer group above 200k messages and rising. Emails delayed.',
    severity: 'high', service: 'notifications', status: 'identified', reporter: 'sneha', assignee: 'rahul',
    age: 2 * HOUR_MS,
    comments: [['rahul', 'One partition is stuck on a poison message; consumer keeps retrying it.']],
  },
  {
    title: 'Search results missing newly added products',
    description: 'Products created in the last few hours do not appear in search. Indexer seems behind.',
    severity: 'medium', service: 'search', status: 'open', reporter: 'rahul', assignee: null,
    age: 40 * MIN,
    comments: [],
  },
  {
    title: 'TLS certificate for status page expires in 5 days',
    description: 'Cert monitor warning for status.example.com. Auto-renewal did not trigger.',
    severity: 'low', service: 'status-page', status: 'open', reporter: 'admin', assignee: 'sneha',
    age: 26 * HOUR_MS,
    comments: [],
  },
  {
    title: 'Memory leak suspected in auth-service pods',
    description: 'Memory of auth-service pods grows steadily and pods restart every ~6 hours.',
    severity: 'high', service: 'auth-service', status: 'investigating', reporter: 'priya', assignee: 'sneha',
    age: 90 * MIN,
    comments: [],
  },
  {
    title: 'Checkout API latency spike during flash sale',
    description: 'p99 latency of checkout-api jumped to 3s during the flash sale; HPA did not scale out.',
    severity: 'high', service: 'checkout-api', status: 'closed', reporter: 'rahul', assignee: 'priya',
    age: 8 * 24 * HOUR_MS, resolveAfter: 150,
    rootCause: 'HPA targeted CPU only, but the service was bound on DB connections; CPU never crossed the threshold.',
    resolution: 'Increased the DB connection pool, added a custom metric (in-flight requests) to the HPA, and pre-scaled before sales.',
    comments: [],
  },
];

async function seed() {
  await connectDB(env.mongoUri);
  console.log('Connected. Clearing collections...');
  await Promise.all([User.deleteMany({}), Incident.deleteMany({}), Comment.deleteMany({}), ActivityLog.deleteMany({})]);
  await Incident.syncIndexes();

  const users = {};
  for (const u of USERS) {
    users[u.key] = await User.create({ name: u.name, email: u.email, role: u.role, passwordHash: await User.hashPassword(u.password) });
  }

  for (const spec of INCIDENTS) {
    const createdAt = ago(spec.age);
    const resolvedAt = spec.resolveAfter ? new Date(createdAt.getTime() + spec.resolveAfter * MIN) : null;
    const doc = new Incident({
      title: spec.title,
      description: spec.description,
      severity: spec.severity,
      service: spec.service,
      status: spec.status,
      createdBy: users[spec.reporter]._id,
      assignee: spec.assignee ? users[spec.assignee]._id : null,
      slaDueAt: computeSlaDueAt(spec.severity, createdAt),
      resolvedAt,
      closedAt: spec.status === 'closed' ? new Date(resolvedAt.getTime() + 60 * MIN) : null,
      rootCause: spec.rootCause || '',
      resolution: spec.resolution || '',
    });
    await doc.validate();
    // Insert through the driver so the historical createdAt/updatedAt are kept.
    const raw = doc.toObject({ virtuals: false });
    raw.createdAt = createdAt;
    raw.updatedAt = resolvedAt || createdAt;
    await Incident.collection.insertOne(raw);

    // Rebuild a plausible audit trail for the incident's history.
    const logs = [];
    let t = createdAt.getTime();
    const step = (minutes) => new Date((t += minutes * MIN));
    const push = (actor, action, from, to, at) => logs.push({ incidentId: doc._id, actor: users[actor]._id, action, from, to, timestamp: at });

    push(spec.reporter, 'created', null, { severity: spec.severity }, createdAt);
    if (spec.assignee) {
      push('admin', 'assigned', null, { id: String(users[spec.assignee]._id), name: users[spec.assignee].name }, step(3));
    }
    const actor = spec.assignee || 'admin';
    const path = ['open', 'investigating', 'identified', 'resolved', 'closed'];
    const target = path.indexOf(spec.status);
    for (let i = 1; i <= target; i += 1) {
      const at = path[i] === 'resolved' ? resolvedAt : path[i] === 'closed' ? new Date(resolvedAt.getTime() + 60 * MIN) : step(5);
      push(actor, path[i] === 'resolved' ? 'resolved' : 'status_changed', path[i - 1], path[i], at);
    }
    for (const [who, body] of spec.comments) {
      const at = step(4);
      await Comment.collection.insertOne({ incidentId: doc._id, author: users[who]._id, body, createdAt: at, updatedAt: at });
      push(who, 'commented', null, null, at);
    }
    await ActivityLog.insertMany(logs);
  }

  console.log(`Seeded ${USERS.length} users and ${INCIDENTS.length} incidents.`);
  USERS.forEach((u) => console.log(`  ${u.role.padEnd(8)} ${u.email} / ${u.password}`));
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
