const router = require('express').Router();
const ctrl = require('../controllers/incidentController');
const comments = require('../controllers/commentController');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const v = require('../validators/incident');
const { idParam } = require('../validators/common');

router.use(auth);

router.route('/')
  .get(validate({ query: v.listQuery }), ctrl.list)
  .post(validate({ body: v.create }), ctrl.create);

router.route('/:id')
  .get(validate({ params: idParam }), ctrl.get)
  .patch(validate({ params: idParam, body: v.update }), ctrl.update)
  .delete(requireRole('admin'), validate({ params: idParam }), ctrl.remove);

router.patch('/:id/assign', requireRole('admin'), validate({ params: idParam, body: v.assign }), ctrl.assign);
router.patch('/:id/status', validate({ params: idParam, body: v.status }), ctrl.changeStatus);

router.route('/:id/comments')
  .get(validate({ params: idParam }), comments.list)
  .post(validate({ params: idParam, body: v.comment }), comments.add);

router.get('/:id/activity', validate({ params: idParam }), comments.activity);

module.exports = router;
