const kb = require('../services/knowledgeBaseService');
const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');

exports.search = asyncHandler(async (req, res) => {
  const { items, meta } = await kb.search(req.validatedQuery);
  ok(res, items, 200, meta);
});

exports.similar = asyncHandler(async (req, res) => ok(res, await kb.similar(req.validatedQuery.text)));
