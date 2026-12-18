const router = require('express').Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/userController');
const { Joi, idParam } = require('../validators/common');
const { ROLES } = require('../constants/incident');

router.use(auth);

router.get('/directory', ctrl.directory);
router.get('/', requireRole(ROLES.ADMIN), ctrl.list);
router.patch(
  '/:id/role',
  requireRole(ROLES.ADMIN),
  validate({ params: idParam, body: Joi.object({ role: Joi.string().valid(...Object.values(ROLES)).required() }) }),
  ctrl.changeRole
);

module.exports = router;
