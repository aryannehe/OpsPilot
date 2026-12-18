const commentService = require('../services/commentService');
const activityService = require('../services/activityService');
const incidentService = require('../services/incidentService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.list = asyncHandler(async (req, res) => ok(res, await commentService.list(req.params.id)));

exports.add = asyncHandler(async (req, res) => ok(res, await commentService.add(req.params.id, req.body.body, req.user), 201));

exports.activity = asyncHandler(async (req, res) => {
  await incidentService.findOrThrow(req.params.id);
  ok(res, await activityService.listForIncident(req.params.id));
});
