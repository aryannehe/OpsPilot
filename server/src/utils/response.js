// Single success envelope used by every controller: { success: true, data, meta? }
function ok(res, data, status = 200, meta) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

module.exports = { ok };
