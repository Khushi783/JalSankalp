
const router = require('express').Router();

const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const adminController = require('../controllers/adminController');

// All routes require Admin login
router.use(authMiddleware, adminMiddleware);

// Read-only database monitor (admin-only; route-level auth applies above)
router.get('/database/overview', adminController.databaseOverview);
router.get('/database/tables/:table', adminController.databaseTableRows);

// Complaint management
router.get('/complaints', adminController.allComplaints);

// Worker management and assignment
router.get('/workers', adminController.getWorkers);
router.post('/workers', adminController.createWorker);
router.put('/workers/:workerId/departments', adminController.updateWorkerDepartments);
router.post('/admins', adminController.createAdmin);
router.put(
  '/complaints/:complaintId/assign',
  adminController.assignWorker
);

// Department management
router.get('/departments', adminController.getDepartments);
router.post('/departments', adminController.createDepartment);
router.put('/departments/:id', adminController.updateDepartment);
router.delete('/departments/:id', adminController.deleteDepartment);

// Category management
router.get('/categories', adminController.getCategories);
router.post('/categories', adminController.createCategory);
router.put('/categories/:id', adminController.updateCategory);
router.delete('/categories/:id', adminController.deleteCategory);

// Department-wise analytics
router.get('/department-stats', adminController.departmentStats);
// Resolution proof verification
router.put(
  '/complaints/:complaintId/verify',
  adminController.verifyResolution
);

router.put(
  '/complaints/:complaintId/reject',
  adminController.rejectResolution
);
module.exports = router;
