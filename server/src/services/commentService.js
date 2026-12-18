const { Comment } = require('../models');
const incidentService = require('./incidentService');
const activity = require('./activityService');

async function list(incidentId) {
  await incidentService.findOrThrow(incidentId);
  return Comment.find({ incidentId }).sort({ createdAt: 1 }).populate('author', 'name role');
}

async function add(incidentId, body, user) {
  await incidentService.findOrThrow(incidentId);
  const comment = await Comment.create({ incidentId, author: user._id, body });
  await activity.log({ incidentId, actor: user._id, action: 'commented' });
  return comment.populate('author', 'name role');
}

module.exports = { list, add };
