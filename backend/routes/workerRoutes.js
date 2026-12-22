
const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const authMiddleware = require('../middleware/authMiddleware');
const workerController = require('../controllers/workerController');

const EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const upload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', 'uploads'),
    filename: (req, file, cb) => {
      cb(null, crypto.randomUUID() + EXT[file.mimetype]);
    }
  }),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) {
      return cb(null, true);
    }

    cb(
      Object.assign(
        new Error('Only JPG, PNG or WEBP images are allowed.'),
        { status: 400 }
      )
    );
  }
});

router.use(authMiddleware);

const workerOnly = (req, res, next) => {
  if (req.user.role !== 'worker') {
    return res.status(403).json({
      message: 'Worker access only.'
    });
  }
  next();
};

router.get('/assignments', workerOnly, workerController.myAssignments);

router.put(
  '/complaints/:id/status',
  workerOnly,
  workerController.updateStatus
);

router.post(
  '/complaints/:id/resolution-proof',
  workerOnly,
  upload.single('image'),
  workerController.uploadResolutionProof
);

router.post(
  '/complaints/:id/location',
  workerOnly,
  workerController.updateLocation
);

router.delete(
  '/complaints/:id/location',
  workerOnly,
  workerController.stopLocation
);

module.exports = router;
