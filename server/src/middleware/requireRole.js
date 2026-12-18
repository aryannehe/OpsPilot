const ApiError = require('../utils/ApiError');

/** Route guard: requireRole('admin') -> 403 for any other role. Must run after auth. */
module.exports = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
  return next();
};
