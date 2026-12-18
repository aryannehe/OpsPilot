const ApiError = require('../utils/ApiError');
const { User } = require('../models');
const { ROLES } = require('../constants/incident');

async function list() {
  return User.find().sort({ createdAt: 1 });
}

/** Minimal directory (name + role) for assignee pickers and filters. */
async function directory() {
  return User.find().select('name role').sort({ name: 1 }).lean();
}

/** Admins can change roles, but the system must never be left without an admin. */
async function changeRole(id, role, actor) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === role) return user;

  if (user.role === ROLES.ADMIN && role !== ROLES.ADMIN) {
    if (String(user._id) === String(actor._id)) {
      throw ApiError.conflict('You cannot remove your own admin role', 'SELF_DEMOTION');
    }
    const admins = await User.countDocuments({ role: ROLES.ADMIN });
    if (admins <= 1) throw ApiError.conflict('At least one admin must remain', 'LAST_ADMIN');
  }

  user.role = role;
  await user.save();
  return user;
}

module.exports = { list, directory, changeRole };
