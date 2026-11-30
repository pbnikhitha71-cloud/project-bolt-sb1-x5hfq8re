const express = require('express');
const { selectFrom, insertInto, updateTable } = require('../config/database');
const { requireAuth, requireStudent, requireFaculty, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function generateComplaintId() {
  const year = new Date().getFullYear();
  const random = Math.floor(1000 + Math.random() * 9000);
  return `CMP-${year}-${random}`;
}

router.post('/', requireAuth, requireStudent, async (req, res) => {
  try {
    const { title, description, category } = req.body;

    if (!title || !description || !category) {
      return res.status(400).json({ error: 'Title, description, and category are required.' });
    }

    if (!['Infrastructure', 'Electricity', 'Wi-Fi', 'Classroom', 'Laboratory', 'Other'].includes(category)) {
      return res.status(400).json({ error: 'Invalid category.' });
    }

    let complaintId = generateComplaintId();
    const existing = await selectFrom('complaints', { select: 'id', filter: { complaint_id: complaintId } });
    if (existing.length > 0) {
      complaintId = generateComplaintId();
    }

    const complaint = await insertInto('complaints', {
      complaint_id: complaintId,
      student_id: req.session.user.id,
      title,
      description,
      category,
    });

    res.status(201).json({ message: 'Complaint submitted', complaintId, id: complaint.id });
  } catch (err) {
    console.error('Submit complaint error:', err);
    res.status(500).json({ error: 'Failed to submit complaint.' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const role = req.session.user.role;
    let opts = { order: 'created_at.desc' };

    if (role === 'student') {
      opts.filter = { student_id: req.session.user.id };
    } else if (role === 'faculty') {
      opts.filter = { assigned_faculty_id: req.session.user.id };
    }

    const complaints = await selectFrom('complaints', opts);

    const userIds = new Set();
    complaints.forEach(c => {
      userIds.add(c.student_id);
      if (c.assigned_faculty_id) userIds.add(c.assigned_faculty_id);
    });

    const users = userIds.size > 0
      ? await selectFrom('users', { select: 'id,full_name,department', filter: {} })
      : [];
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const result = complaints.map(c => ({
      ...c,
      student_name: userMap[c.student_id]?.full_name || null,
      department: userMap[c.student_id]?.department || null,
      faculty_name: c.assigned_faculty_id ? userMap[c.assigned_faculty_id]?.full_name || null : null,
    }));

    res.json({ complaints: result });
  } catch (err) {
    console.error('List complaints error:', err);
    res.status(500).json({ error: 'Failed to fetch complaints.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const role = req.session.user.role;
    const id = req.params.id;

    const opts = { filter: { id } };
    if (role === 'student') {
      opts.filter.student_id = req.session.user.id;
    } else if (role === 'faculty') {
      opts.filter.assigned_faculty_id = req.session.user.id;
    }

    const rows = await selectFrom('complaints', opts);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const complaint = rows[0];

    const users = await selectFrom('users', { select: 'id,full_name,email,role,department,student_id', filter: {} });
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    complaint.student_name = userMap[complaint.student_id]?.full_name || null;
    complaint.student_email = userMap[complaint.student_id]?.email || null;
    complaint.department = userMap[complaint.student_id]?.department || null;
    complaint.student_code = userMap[complaint.student_id]?.student_id || null;
    complaint.faculty_name = complaint.assigned_faculty_id ? userMap[complaint.assigned_faculty_id]?.full_name || null : null;

    const updates = await selectFrom('complaint_updates', {
      filter: { complaint_id: id },
      order: 'created_at.desc',
    });

    updates.forEach(u => {
      u.updated_by_name = userMap[u.updated_by]?.full_name || null;
      u.updated_by_role = userMap[u.updated_by]?.role || null;
    });

    res.json({ complaint, updates });
  } catch (err) {
    console.error('Get complaint error:', err);
    res.status(500).json({ error: 'Failed to fetch complaint.' });
  }
});

router.put('/:id/assign', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { faculty_id } = req.body;
    if (!faculty_id) {
      return res.status(400).json({ error: 'Faculty member is required.' });
    }

    const faculty = await selectFrom('users', {
      select: 'id,role',
      filter: { id: faculty_id, role: 'faculty' },
    });
    if (faculty.length === 0) {
      return res.status(400).json({ error: 'Invalid faculty member.' });
    }

    await updateTable('complaints', { id: req.params.id }, {
      assigned_faculty_id: faculty_id,
      status: 'In Progress',
    });

    await insertInto('complaint_updates', {
      complaint_id: req.params.id,
      updated_by: req.session.user.id,
      old_status: 'Pending',
      new_status: 'In Progress',
      remark: 'Complaint assigned to faculty member',
    });

    res.json({ message: 'Complaint assigned successfully' });
  } catch (err) {
    console.error('Assign complaint error:', err);
    res.status(500).json({ error: 'Failed to assign complaint.' });
  }
});

router.put('/:id/status', requireAuth, requireFaculty, async (req, res) => {
  try {
    const { status, remark } = req.body;

    if (!['Pending', 'In Progress', 'Resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    const complaints = await selectFrom('complaints', {
      filter: { id: req.params.id, assigned_faculty_id: req.session.user.id },
    });
    if (complaints.length === 0) {
      return res.status(403).json({ error: 'This complaint is not assigned to you.' });
    }

    const oldStatus = complaints[0].status;
    await updateTable('complaints', { id: req.params.id }, { status });

    await insertInto('complaint_updates', {
      complaint_id: req.params.id,
      updated_by: req.session.user.id,
      old_status: oldStatus,
      new_status: status,
      remark: remark || null,
    });

    res.json({ message: 'Complaint status updated' });
  } catch (err) {
    console.error('Update complaint status error:', err);
    res.status(500).json({ error: 'Failed to update complaint status.' });
  }
});

router.get('/faculty/list', requireAuth, requireAdmin, async (req, res) => {
  try {
    const rows = await selectFrom('users', {
      select: 'id,full_name,department',
      filter: { role: 'faculty', status: 'active' },
      order: 'full_name.asc',
    });
    res.json({ faculty: rows });
  } catch (err) {
    console.error('List faculty error:', err);
    res.status(500).json({ error: 'Failed to fetch faculty list.' });
  }
});

module.exports = router;
