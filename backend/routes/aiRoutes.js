
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middleware/authMiddleware');
const aiController = require('../controllers/aiController');

// Analyse a complaint using Gemini AI
router.post(
  '/:complaintId/analyze',
  authMiddleware,
  aiController.analyze
);

module.exports = router;
