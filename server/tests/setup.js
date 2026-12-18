const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { User } = require('../src/models');
const { signToken } = require('../src/services/authService');

process.env.NODE_ENV = 'test';

let replSet;

/** Single-node replica set so transactions (used by delete) work like production Atlas. */
async function startDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  // Jest's CommonJS sandbox can't run the driver's dynamic import('os'), so hand it in directly.
  await mongoose.connect(replSet.getUri(), { runtimeAdapters: { os: require('os') } });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

async function stopDb() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
}

async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

async function makeUser(overrides = {}) {
  const n = Math.random().toString(36).slice(2, 8);
  const user = await User.create({
    name: overrides.name || `User ${n}`,
    email: overrides.email || `user_${n}@test.dev`,
    role: overrides.role || 'engineer',
    passwordHash: await User.hashPassword(overrides.password || 'Password@123'),
  });
  return { user, token: signToken(user), auth: { Authorization: `Bearer ${signToken(user)}` } };
}

module.exports = { startDb, stopDb, clearDb, makeUser };
