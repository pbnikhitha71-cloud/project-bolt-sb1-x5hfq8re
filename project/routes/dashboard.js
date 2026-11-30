const express = require('express');
const { selectFrom } = require('../config/database');
const { requireAuth, requireStudent, requireFaculty, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function countBy(arr, key, val) {
  return arr.filter(x => x[key] === val).length;
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

router.get('/student', requireAuth, requireStudent, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const complaints = await selectFrom('complaints', { select: 'id,status', filter: { student_id: userId } });
    const bookings = await selectFrom('resource_bookings', {
      filter: { student_id: userId, status: 'Approved' },
      order: 'booking_date.asc,start_time.asc',
      limit: 5,
    });
    const upcomingBookings = bookings.filter(b => b.booking_date >= todayStr());

    const regs = await selectFrom('event_registrations', { filter: { student_id: userId } });
    const eventIds = regs.map(r => r.event_id);
    const allEvents = eventIds.length > 0 ? await selectFrom('events', { order: 'event_date.asc' }) : [];
    const registeredEvents = allEvents.filter(e => eventIds.includes(e.id) && e.event_date >= todayStr()).slice(0, 5);

    const recentAnnouncements = await selectFrom('announcements', { order: 'created_at.desc', limit: 5 });

    res.json({
      stats: {
        total_complaints: complaints.length,
        pending_complaints: countBy(complaints, 'status', 'Pending'),
        in_progress_complaints: countBy(complaints, 'status', 'In Progress'),
        resolved_complaints: countBy(complaints, 'status', 'Resolved'),
      },
      upcomingBookings,
      registeredEvents,
      recentAnnouncements,
    });
  } catch (err) {
    console.error('Student dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard.' });
  }
});

router.get('/faculty', requireAuth, requireFaculty, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const complaints = await selectFrom('complaints', {
      filter: { assigned_faculty_id: userId },
      order: 'updated_at.desc',
      limit: 10,
    });
    const allAssigned = await selectFrom('complaints', { select: 'id,status', filter: { assigned_faculty_id: userId } });

    const userIds = [...new Set(complaints.map(c => c.student_id))];
    const users = userIds.length > 0 ? await selectFrom('users', { select: 'id,full_name,department' }) : [];
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const assignedComplaints = complaints.map(c => ({
      ...c,
      student_name: userMap[c.student_id]?.full_name || null,
      department: userMap[c.student_id]?.department || null,
    }));

    const pendingBookingsRows = await selectFrom('resource_bookings', {
      filter: { status: 'Pending' },
      order: 'created_at.desc',
      limit: 10,
    });
    const bookingUserIds = [...new Set(pendingBookingsRows.map(b => b.student_id))];
    const bookingUsers = bookingUserIds.length > 0 ? await selectFrom('users', { select: 'id,full_name' }) : [];
    const bookingUserMap = {};
    bookingUsers.forEach(u => { bookingUserMap[u.id] = u; });

    const pendingBookings = pendingBookingsRows.map(b => ({
      ...b,
      student_name: bookingUserMap[b.student_id]?.full_name || null,
    }));

    res.json({
      stats: {
        total_assigned: allAssigned.length,
        pending: countBy(allAssigned, 'status', 'Pending'),
        in_progress: countBy(allAssigned, 'status', 'In Progress'),
        resolved: countBy(allAssigned, 'status', 'Resolved'),
      },
      assignedComplaints,
      pendingBookings,
    });
  } catch (err) {
    console.error('Faculty dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard.' });
  }
});

router.get('/admin', requireAuth, requireAdmin, async (req, res) => {
  try {
    const users = await selectFrom('users', { select: 'id,role,status' });
    const complaints = await selectFrom('complaints', { select: 'id,status' });
    const bookings = await selectFrom('resource_bookings', { select: 'id,status' });
    const events = await selectFrom('events', { select: 'id' });
    const registrations = await selectFrom('event_registrations', { select: 'id' });

    const recentComplaintsRows = await selectFrom('complaints', {
      order: 'created_at.desc',
      limit: 5,
    });
    const complaintUserIds = [...new Set(recentComplaintsRows.map(c => c.student_id))];
    const complaintUsers = complaintUserIds.length > 0 ? await selectFrom('users', { select: 'id,full_name' }) : [];
    const complaintUserMap = {};
    complaintUsers.forEach(u => { complaintUserMap[u.id] = u; });

    const recentComplaints = recentComplaintsRows.map(c => ({
      id: c.id,
      complaint_id: c.complaint_id,
      title: c.title,
      category: c.category,
      status: c.status,
      created_at: c.created_at,
      student_name: complaintUserMap[c.student_id]?.full_name || null,
    }));

    const recentUsers = await selectFrom('users', {
      select: 'id,full_name,email,role,created_at',
      order: 'created_at.desc',
      limit: 5,
    });

    res.json({
      userStats: {
        total_users: users.length,
        total_students: countBy(users, 'role', 'student'),
        total_faculty: countBy(users, 'role', 'faculty'),
        total_admins: countBy(users, 'role', 'admin'),
        active_users: countBy(users, 'status', 'active'),
      },
      complaintStats: {
        total_complaints: complaints.length,
        pending: countBy(complaints, 'status', 'Pending'),
        in_progress: countBy(complaints, 'status', 'In Progress'),
        resolved: countBy(complaints, 'status', 'Resolved'),
      },
      bookingStats: {
        total_bookings: bookings.length,
        pending: countBy(bookings, 'status', 'Pending'),
        approved: countBy(bookings, 'status', 'Approved'),
        rejected: countBy(bookings, 'status', 'Rejected'),
      },
      eventStats: {
        total_events: events.length,
        total_registrations: registrations.length,
      },
      recentComplaints,
      recentUsers,
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard.' });
  }
});

module.exports = router;
