
const db = require('../config/db');
const { analyzeComplaint } = require('../services/geminiService');

exports.analyze = async (req, res) => {
  try {
    const complaintId = Number(req.params.complaintId);

    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({
        message: 'Invalid complaint ID'
      });
    }

    // Check that this complaint belongs to the logged-in user
    const [complaints] = await db.execute(
      'SELECT id, description, category FROM complaints WHERE id = ? AND user_id = ?',
      [complaintId, req.user.id]
    );

    if (complaints.length === 0) {
      return res.status(404).json({
        message: 'Complaint not found'
      });
    }

    const complaint = complaints[0];

    // Get AI analysis from Gemini
    const result = await analyzeComplaint(
      complaint.description,
      complaint.category
    );

    // Save the complete AI result in MySQL
    const analysisData = JSON.stringify({
      category: result.category,
      summary: result.summary
    });

    await db.execute(
      `INSERT INTO ai_analysis
       (complaint_id, analysis, severity, suggested_action)
       VALUES (?, ?, ?, ?)`,
      [
        complaintId,
        analysisData,
        result.severity,
        result.suggested_action
      ]
    );

    res.status(200).json({
      message: 'AI analysis completed successfully',
      complaintId,
      result
    });

  } catch (error) {
    console.error('Gemini AI Error:', error);

    res.status(500).json({
      message: 'AI analysis failed. Please try again.'
    });
  }
};
