const router = require('express').Router();

router.use('/auth', require('./authRoutes'));
router.use('/incidents', require('./incidentRoutes'));

module.exports = router;
