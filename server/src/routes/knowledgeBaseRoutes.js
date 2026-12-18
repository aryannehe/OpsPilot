const router = require('express').Router();
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/knowledgeBaseController');
const { Joi } = require('../validators/common');

router.use(auth);

router.get(
  '/',
  validate({
    query: Joi.object({
      q: Joi.string().trim().max(200).allow(''),
      service: Joi.string().trim().max(60),
      page: Joi.number().integer().min(1).default(1),
      limit: Joi.number().integer().min(1).max(50).default(10),
    }),
  }),
  ctrl.search
);

router.get('/similar', validate({ query: Joi.object({ text: Joi.string().trim().max(500).allow('').default('') }) }), ctrl.similar);

module.exports = router;
