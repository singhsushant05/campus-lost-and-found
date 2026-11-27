const express = require('express');
const multer = require('multer');
const {
  createItem,
  listItems,
  getItemById,
  updateItemStatus,
  deleteItem,
} = require('../db');
const { uploadImage, deleteImage } = require('../storage');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files (JPG, PNG, WEBP, GIF) are allowed.'));
    }
    return cb(null, true);
  },
});

const VALID_TYPES = new Set(['lost', 'found']);
const VALID_STATUSES = new Set(['open', 'recovered', 'closed']);

router.get('/', async (req, res, next) => {
  try {
    const { q = '', type = '', category = '', status = '', userId = '' } = req.query;

    if (type && !VALID_TYPES.has(type)) {
      return res.status(400).json({ error: 'Invalid type filter.' });
    }
    if (status && !VALID_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid status filter.' });
    }

    const items = await listItems({ q, type, category, status, userId });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await getItemById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const {
      title,
      type,
      category = 'Other',
      description,
      location,
      itemDate,
      contactInfo = '',
    } = req.body || {};

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Item title is required.' });
    }
    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ error: 'Type must be "lost" or "found".' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required.' });
    }
    if (!location || !location.trim()) {
      return res.status(400).json({ error: 'Campus location is required.' });
    }

    const resolvedDate = itemDate && itemDate.trim() ? itemDate.trim() : new Date().toISOString().slice(0, 10);
    const { imageUrl, imagePath } = await uploadImage(req.file);

    const item = await createItem({
      userId: req.user.sub,
      title,
      type,
      category,
      description,
      location,
      itemDate: resolvedDate,
      contactInfo,
      imageUrl,
      imagePath,
    });

    return res.status(201).json({ item });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Status must be open, recovered, or closed.' });
    }

    const existing = await getItemById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    if (existing.user_id !== req.user.sub) {
      return res.status(403).json({ error: 'Only the person who posted this item can update its status.' });
    }

    const item = await updateItemStatus(req.params.id, status);
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await getItemById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    if (existing.user_id !== req.user.sub) {
      return res.status(403).json({ error: 'Only the person who posted this item can delete it.' });
    }

    await deleteImage(existing.image_path);
    await deleteItem(req.params.id);
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

