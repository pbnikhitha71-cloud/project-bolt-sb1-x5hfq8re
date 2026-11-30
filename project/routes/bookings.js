const express = require('express');
const { selectFrom, insertInto, updateTable } = require('../config/database');
const { requireAuth, requireStudent, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const RESOURCES = {
  'Seminar Hall': ['Main Auditorium', 'Seminar Hall A', 'Seminar Hall B', 'Conference Room'],
  'Classroom': ['Room 101', 'Room 102', 'Room 201', 'Room 202', 'Room 301'],
  'Laboratory': ['Computer Lab 1', 'Computer Lab 2', 'Physics Lab', 'Chemistry Lab', 'Electronics Lab'],
};

function timesOverlap(s1, e1, s2, e2) {
  return s1 < e2 && e1 > s2;
}

router.post('/', requireAuth, requireStudent, async (req, res) => {
  try {
    const { resource_type, resource_name, booking_date, start_time, end_time, purpose } = req.body;

    if (!resource_type || !resource_name || !booking_date || !start_time || !end_time || !purpose) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    if (!RESOURCES[resource_type]) {
      return res.status(400).json({ error: 'Invalid resource type.' });
    }

    if (start_time >= end_time) {
      return res.status(400).json({ error: 'End time must be after start time.' });
    }

    const approved = await selectFrom('resource_bookings', {
      filter: { resource_name, booking_date, status: 'Approved' },
    });

    const hasOverlap = approved.some(b => timesOverlap(start_time, end_time, b.start_time, b.end_time));
    if (hasOverlap) {
      return res.status(409).json({ error: 'This resource is already booked for the selected time slot.' });
    }

    const booking = await insertInto('resource_bookings', {
      student_id: req.session.user.id,
      resource_type,
      resource_name,
      booking_date,
      start_time,
      end_time,
      purpose,
    });

    res.status(201).json({ message: 'Booking request submitted', id: booking.id });
  } catch (err) {
    console.error('Create booking error:', err);
    res.status(500).json({ error: 'Failed to create booking.' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const role = req.session.user.role;
    const opts = { order: 'created_at.desc' };

    if (role === 'student') {
      opts.filter = { student_id: req.session.user.id };
    }

    const bookings = await selectFrom('resource_bookings', opts);

    const userIds = [...new Set(bookings.map(b => b.student_id))];
    const users = userIds.length > 0
      ? await selectFrom('users', { select: 'id,full_name,department,student_id' })
      : [];
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const result = bookings.map(b => ({
      ...b,
      student_name: userMap[b.student_id]?.full_name || null,
      department: userMap[b.student_id]?.department || null,
      student_code: userMap[b.student_id]?.student_id || null,
    }));

    res.json({ bookings: result });
  } catch (err) {
    console.error('List bookings error:', err);
    res.status(500).json({ error: 'Failed to fetch bookings.' });
  }
});

router.get('/availability', requireAuth, async (req, res) => {
  try {
    const { resource_name, booking_date } = req.query;
    if (!resource_name || !booking_date) {
      return res.status(400).json({ error: 'Resource name and date are required.' });
    }

    const rows = await selectFrom('resource_bookings', {
      select: 'start_time,end_time',
      filter: { resource_name, booking_date, status: 'Approved' },
      order: 'start_time.asc',
    });

    res.json({ booked_slots: rows });
  } catch (err) {
    console.error('Check availability error:', err);
    res.status(500).json({ error: 'Failed to check availability.' });
  }
});

router.put('/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    if (status === 'Approved') {
      const booking = await selectFrom('resource_bookings', { filter: { id: req.params.id } });
      if (booking.length === 0) {
        return res.status(404).json({ error: 'Booking not found.' });
      }
      const b = booking[0];
      const approved = await selectFrom('resource_bookings', {
        filter: { resource_name: b.resource_name, booking_date: b.booking_date, status: 'Approved' },
      });
      const overlaps = approved.some(o => o.id !== parseInt(req.params.id) && timesOverlap(b.start_time, b.end_time, o.start_time, o.end_time));
      if (overlaps) {
        return res.status(409).json({ error: 'Cannot approve: overlapping approved booking exists.' });
      }
    }

    await updateTable('resource_bookings', { id: req.params.id }, { status });
    res.json({ message: 'Booking status updated' });
  } catch (err) {
    console.error('Update booking status error:', err);
    res.status(500).json({ error: 'Failed to update booking status.' });
  }
});

module.exports = router;
