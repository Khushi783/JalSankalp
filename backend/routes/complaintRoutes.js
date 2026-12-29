const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const c = require('../controllers/complaintController');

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
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype]
      ? cb(null, true)
      : cb(
          Object.assign(
            new Error('Only JPG, PNG or WEBP images are allowed.'),
            { status: 400 }
          )
        )
});

router.use(require('../middleware/authMiddleware'));

router.get('/', c.mine);
router.get('/:id/worker-location', c.workerLocation);
router.get('/:id/timeline', c.timeline);
router.get('/categories', c.listCategories);
router.post('/', upload.single('image'), c.create);
router.delete('/:id/image', c.deleteImage);

module.exports = router;