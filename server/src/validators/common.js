const Joi = require('joi');

const objectId = Joi.string().hex().length(24);
const idParam = Joi.object({ id: objectId.required() });

module.exports = { Joi, objectId, idParam };
