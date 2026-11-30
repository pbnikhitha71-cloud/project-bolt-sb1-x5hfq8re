const express = require('express');
const multer = require('multer');
const path = require('path');
const { selectFrom, insertInto, updateTable, deleteFrom } = require('../config/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `item-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype);
    cb(ok ? null : new Error('Only image files are allowed'), ok);
  },
});

router.post('/', requireAuth, upload.single('image'), async (req, res) => {
  try {
    const { type, item_name, category, description, location, date_reported, contact } = req.body;

    if (!type || !item_name || !category || !date_reported) {
      return res.status(400).json({ error: 'Type, item name, category, and date are required.' });
    }

    if (!['lost', 'found'].includes(type)) {
      return res.status(400).json({ error: 'Type must be "lost" or "found".' });
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

    const item = await insertInto('lost_found_items', {
      user_id: req.session.user.id,
      type,
      item_name,
      category,
      description: description || null,
      location: location || null,
      date_reported,
      contact: contact || null,
      image_path: imagePath,
    });

    res.status(201).json({ message: 'Report created', id: item.id });
  } catch (err) {
    console.error('Create lost/found error:', err);
    if (err.message === 'Only image files are allowed') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Failed to create report.' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const { search, type, category } = req.query;
    const opts = { order: 'created_at.desc' };

    if (type && type !== 'all') {
      opts.filter = { ...(opts.filter || {}), type };
    }
    if (category && category !== 'all') {
      opts.filter = { ...(opts.filter || {}), category };
    }
    if (search) {
      opts.like = { item_name: `%${search}%` };
    }

    const items = await selectFrom('lost_found_items', opts);

    const userIds = [...new Set(items.map(i => i.user_id))];
    const users = userIds.length > 0
      ? await selectFrom('users', { select: 'id,full_name,email,phone' })
      : [];
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const result = items.map(i => ({
      ...i,
      reporter_name: userMap[i.user_id]?.full_name || null,
      reporter_email: userMap[i.user_id]?.email || null,
      reporter_phone: userMap[i.user_id]?.phone || null,
    }));

    res.json({ items: result });
  } catch (err) {
    console.error('List lost/found error:', err);
    res.status(500).json({ error: 'Failed to fetch items.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const rows = await selectFrom('lost_found_items', { filter: { id: req.params.id } });
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const item = rows[0];
    const users = await selectFrom('users', { select: 'id,full_name,email,phone' });
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    item.reporter_name = userMap[item.user_id]?.full_name || null;
    item.reporter_email = userMap[item.user_id]?.email || null;
    item.reporter_phone = userMap[item.user_id]?.phone || null;

    const messages = await selectFrom('messages', {
      filter: { item_id: req.params.id },
      order: 'created_at.asc',
    });

    messages.forEach(m => {
      m.sender_name = userMap[m.sender_id]?.full_name || null;
      m.receiver_name = userMap[m.receiver_id]?.full_name || null;
    });

    res.json({ item, messages });
  } catch (err) {
    console.error('Get item error:', err);
    res.status(500).json({ error: 'Failed to fetch item.' });
  }
});

router.post('/:id/messages', requireAuth, async (req, res) => {
  try {
    const { receiver_id, message } = req.body;
    if (!receiver_id || !message) {
      return res.status(400).json({ error: 'Receiver and message are required.' });
    }

    const items = await selectFrom('lost_found_items', { select: 'id', filter: { id: req.params.id } });
    if (items.length === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const msg = await insertInto('messages', {
      item_id: req.params.id,
      sender_id: req.session.user.id,
      receiver_id,
      message,
    });

    res.status(201).json({ message: 'Message sent', id: msg.id });
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

router.put('/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['open', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    await updateTable('lost_found_items', { id: req.params.id }, { status });
    res.json({ message: 'Item status updated' });
  } catch (err) {
    console.error('Update item status error:', err);
    res.status(500).json({ error: 'Failed to update item status.' });
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await deleteFrom('lost_found_items', { id: req.params.id });
    res.json({ message: 'Report deleted' });
  } catch (err) {
    console.error('Delete item error:', err);
    res.status(500).json({ error: 'Failed to delete report.' });
  }
});

module.exports = router;
