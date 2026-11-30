const express = require('express');
const multer = require('multer');
const path = require('path');
const { selectFrom, insertInto, updateTable, deleteFrom } = require('../config/database');
const { requireAuth, requireStudent, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `event-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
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

router.get('/', requireAuth, async (req, res) => {
  try {
    const events = await selectFrom('events', { order: 'event_date.asc' });
    const registrations = await selectFrom('event_registrations', { select: 'event_id,student_id' });

    const result = events.map(e => {
      const regs = registrations.filter(r => r.event_id === e.id);
      return {
        ...e,
        registered_count: regs.length,
        is_registered: regs.some(r => r.student_id === req.session.user.id) ? 1 : 0,
      };
    });

    res.json({ events: result });
  } catch (err) {
    console.error('List events error:', err);
    res.status(500).json({ error: 'Failed to fetch events.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const rows = await selectFrom('events', { filter: { id: req.params.id } });
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    const regs = await selectFrom('event_registrations', { select: 'id', filter: { event_id: req.params.id } });
    res.json({ event: { ...rows[0], registered_count: regs.length } });
  } catch (err) {
    console.error('Get event error:', err);
    res.status(500).json({ error: 'Failed to fetch event.' });
  }
});

router.post('/', requireAuth, requireAdmin, upload.single('image'), async (req, res) => {
  try {
    const { title, description, event_date, event_time, venue, capacity } = req.body;

    if (!title || !event_date || !event_time || !venue) {
      return res.status(400).json({ error: 'Title, date, time, and venue are required.' });
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;

    const event = await insertInto('events', {
      title,
      description: description || null,
      event_date,
      event_time,
      venue,
      capacity: parseInt(capacity) || 100,
      image_path: imagePath,
    });

    res.status(201).json({ message: 'Event created', id: event.id });
  } catch (err) {
    console.error('Create event error:', err);
    res.status(500).json({ error: 'Failed to create event.' });
  }
});

router.put('/:id', requireAuth, requireAdmin, upload.single('image'), async (req, res) => {
  try {
    const { title, description, event_date, event_time, venue, capacity } = req.body;

    const existing = await selectFrom('events', { select: 'id,image_path', filter: { id: req.params.id } });
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : existing[0].image_path;

    await updateTable('events', { id: req.params.id }, {
      title,
      description: description || null,
      event_date,
      event_time,
      venue,
      capacity: parseInt(capacity) || 100,
      image_path: imagePath,
    });

    res.json({ message: 'Event updated' });
  } catch (err) {
    console.error('Update event error:', err);
    res.status(500).json({ error: 'Failed to update event.' });
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await deleteFrom('events', { id: req.params.id });
    res.json({ message: 'Event deleted' });
  } catch (err) {
    console.error('Delete event error:', err);
    res.status(500).json({ error: 'Failed to delete event.' });
  }
});

router.post('/:id/register', requireAuth, requireStudent, async (req, res) => {
  try {
    const eventId = req.params.id;
    const studentId = req.session.user.id;

    const events = await selectFrom('events', { filter: { id: eventId } });
    if (events.length === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const existing = await selectFrom('event_registrations', {
      select: 'id',
      filter: { event_id: eventId, student_id: studentId },
    });
    if (existing.length > 0) {
      return res.status(409).json({ error: 'You have already registered for this event.' });
    }

    const regs = await selectFrom('event_registrations', { select: 'id', filter: { event_id: eventId } });
    if (regs.length >= events[0].capacity) {
      return res.status(409).json({ error: 'This event is at full capacity.' });
    }

    await insertInto('event_registrations', { event_id: eventId, student_id: studentId });
    res.status(201).json({ message: 'Successfully registered for event' });
  } catch (err) {
    console.error('Event registration error:', err);
    res.status(500).json({ error: 'Failed to register for event.' });
  }
});

router.get('/my/registrations', requireAuth, requireStudent, async (req, res) => {
  try {
    const regs = await selectFrom('event_registrations', {
      filter: { student_id: req.session.user.id },
      order: 'registered_at.desc',
    });

    const eventIds = regs.map(r => r.event_id);
    const events = eventIds.length > 0
      ? await selectFrom('events')
      : [];
    const eventMap = {};
    events.forEach(e => { eventMap[e.id] = e; });

    const result = regs.map(r => ({
      ...eventMap[r.event_id],
      registered_at: r.registered_at,
    })).filter(e => e.id);

    res.json({ registrations: result });
  } catch (err) {
    console.error('My registrations error:', err);
    res.status(500).json({ error: 'Failed to fetch registrations.' });
  }
});

module.exports = router;
