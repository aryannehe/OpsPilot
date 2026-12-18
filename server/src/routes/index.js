const router = require('express').Router();

router.use('/auth', require('./authRoutes'));
router.use('/incidents', require('./incidentRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));

module.exports = router;
