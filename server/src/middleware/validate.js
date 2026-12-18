const ApiError = require('../utils/ApiError');

/**
 * validate({ body, query, params }) runs Joi schemas against the request.
 * Unknown keys are stripped and converted values (e.g. "2" -> 2) are written back.
 */
module.exports = (schemas) => (req, res, next) => {
  const details = [];
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const { value, error } = schemas[part].validate(req[part] || {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      error.details.forEach((d) => details.push({ field: d.path.join('.'), message: d.message.replace(/"/g, '') }));
    } else if (part === 'query') {
      // req.query is a getter in Express 5; store the parsed copy separately.
      req.validatedQuery = value;
    } else {
      req[part] = value;
    }
  }
  if (details.length) return next(ApiError.validation('Validation failed', details));
  return next();
};
