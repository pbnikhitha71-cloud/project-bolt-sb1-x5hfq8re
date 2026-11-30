const express = require('express');
const { selectFrom, insertInto, updateTable, deleteFrom } = require('../config/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await selectFrom('announcements', { order: 'created_at.desc' });
    res.json({ announcements: rows });
  } catch (err) {
    console.error('List announcements error:', err);
    res.status(500).json({ error: 'Failed to fetch announcements.' });
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { title, content, priority } = req.body;
    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required.' });
    }

    if (!['low', 'medium', 'high'].includes(priority || 'medium')) {
      return res.status(400).json({ error: 'Invalid priority.' });
    }

    const announcement = await insertInto('announcements', {
      title,
      content,
      priority: priority || 'medium',
    });

    res.status(201).json({ message: 'Announcement created', id: announcement.id });
  } catch (err) {
    console.error('Create announcement error:', err);
    res.status(500).json({ error: 'Failed to create announcement.' });
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { title, content, priority } = req.body;
    await updateTable('announcements', { id: req.params.id }, {
      title,
      content,
      priority: priority || 'medium',
    });
    res.json({ message: 'Announcement updated' });
  } catch (err) {
    console.error('Update announcement error:', err);
    res.status(500).json({ error: 'Failed to update announcement.' });
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await deleteFrom('announcements', { id: req.params.id });
    res.json({ message: 'Announcement deleted' });
  } catch (err) {
    console.error('Delete announcement error:', err);
    res.status(500).json({ error: 'Failed to delete announcement.' });
  }
});

module.exports = router;
