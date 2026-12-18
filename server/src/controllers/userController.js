const userService = require('../services/userService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.list = asyncHandler(async (req, res) => ok(res, await userService.list()));
exports.directory = asyncHandler(async (req, res) => ok(res, await userService.directory()));
exports.changeRole = asyncHandler(async (req, res) =>
  ok(res, await userService.changeRole(req.params.id, req.body.role, req.user))
);
