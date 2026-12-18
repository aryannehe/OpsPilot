const dashboardService = require('../services/dashboardService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.stats = asyncHandler(async (req, res) => ok(res, await dashboardService.stats(req.user)));
