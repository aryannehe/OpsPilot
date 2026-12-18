const service = require('../services/incidentService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await service.list(req.validatedQuery, req.user);
  ok(res, items, 200, meta);
});

exports.create = asyncHandler(async (req, res) => {
  const incident = await service.create(req.body, req.user);
  ok(res, { incident, permissions: service.permissionsFor(req.user, incident) }, 201);
});

exports.get = asyncHandler(async (req, res) => {
  ok(res, await service.getById(req.params.id, req.user));
});

exports.update = asyncHandler(async (req, res) => {
  const incident = await service.update(req.params.id, req.body, req.user);
  ok(res, { incident, permissions: service.permissionsFor(req.user, incident) });
});

exports.assign = asyncHandler(async (req, res) => {
  const incident = await service.assign(req.params.id, req.body.assigneeId, req.user);
  ok(res, { incident, permissions: service.permissionsFor(req.user, incident) });
});

exports.changeStatus = asyncHandler(async (req, res) => {
  const incident = await service.changeStatus(req.params.id, req.body, req.user);
  ok(res, { incident, permissions: service.permissionsFor(req.user, incident) });
});

exports.remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  ok(res, { deleted: true });
});
