const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');

/**
 * Central error translator. Every error leaves the API as
 * { success: false, error: { code, message, details? } }.
 */
// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  let error = err;

  if (err instanceof mongoose.Error.CastError) {
    error = ApiError.badRequest(`Invalid ${err.path}: ${err.value}`);
  } else if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    error = ApiError.validation('Validation failed', details);
  } else if (err && err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    error = ApiError.conflict(`${field} already exists`, 'DUPLICATE');
  } else if (err && err.type === 'entity.parse.failed') {
    error = ApiError.badRequest('Malformed JSON body');
  } else if (!(err instanceof ApiError)) {
    if (process.env.NODE_ENV !== 'test') console.error(err);
    error = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong');
  }

  const body = { success: false, error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  res.status(error.status).json(body);
};
