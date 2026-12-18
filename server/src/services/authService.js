const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { User } = require('../models');
const { ROLES } = require('../constants/incident');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

/** Self-registration always creates an engineer; only an admin can promote. */
async function register({ name, email, password }) {
  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, passwordHash, role: ROLES.ENGINEER });
  return { user, token: signToken(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message for unknown email and wrong password, so accounts can't be enumerated.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  return { user, token: signToken(user) };
}

module.exports = { register, login, signToken };
