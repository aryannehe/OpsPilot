const router = require('express').Router();

router.use('/auth', require('./authRoutes'));
router.use('/incidents', require('./incidentRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));
router.use('/knowledge-base', require('./knowledgeBaseRoutes'));
router.use('/users', require('./userRoutes'));

module.exports = router;
