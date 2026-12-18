const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.register(req.body);
  ok(res, { user, token }, 201);
});

exports.login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.login(req.body);
  ok(res, { user, token });
});

exports.me = asyncHandler(async (req, res) => ok(res, { user: req.user }));
