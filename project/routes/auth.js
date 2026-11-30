const express = require('express');
const bcrypt = require('bcryptjs');
const { selectFrom, insertInto, updateTable, deleteFrom } = require('../config/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { full_name, email, password, role, phone, department, student_id } = req.body;

    if (!full_name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password, and role are required.' });
    }

    if (!['student', 'faculty'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Only student and faculty can self-register.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await selectFrom('users', {
      select: 'id',
      filter: { email },
    });
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const user = await insertInto('users', {
      full_name,
      email,
      password_hash: hash,
      role,
      phone: phone || null,
      department: department || null,
      student_id: student_id || null,
    });

    delete user.password_hash;
    req.session.user = user;
    res.status(201).json({ message: 'Registration successful', user });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed: ' + (err.message || 'Please try again.') });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const rows = await selectFrom('users', {
      filter: { email, status: 'active' },
    });
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = rows[0];
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    delete user.password_hash;
    req.session.user = user;
    res.json({ message: 'Login successful', user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed.' });
    }
    res.clearCookie('unisphere.sid');
    res.json({ message: 'Logged out successfully' });
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.session.user });
});

router.get('/profile', requireAuth, async (req, res) => {
  try {
    const rows = await selectFrom('users', {
      select: 'id,full_name,email,role,phone,department,student_id,profile_image,status,created_at',
      filter: { id: req.session.user.id },
    });
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ user: rows[0] });
  } catch (err) {
    console.error('Profile error:', err);
    res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { full_name, phone, department, profile_image } = req.body;
    const rows = await updateTable('users', { id: req.session.user.id }, {
      full_name: full_name || req.session.user.full_name,
      phone: phone || null,
      department: department || null,
      profile_image: profile_image || null,
    });
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const user = rows[0];
    delete user.password_hash;
    req.session.user = user;
    res.json({ message: 'Profile updated', user });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Admin: manage users
router.get('/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const rows = await selectFrom('users', {
      select: 'id,full_name,email,role,phone,department,student_id,profile_image,status,created_at',
      order: 'created_at.desc',
    });
    res.json({ users: rows });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Failed to list users.' });
  }
});

router.put('/users/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    await updateTable('users', { id: req.params.id }, { status });
    res.json({ message: 'User status updated' });
  } catch (err) {
    console.error('Update user status error:', err);
    res.status(500).json({ error: 'Failed to update user status.' });
  }
});

router.delete('/users/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.session.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }
    await deleteFrom('users', { id: req.params.id });
    res.json({ message: 'User deleted' });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

module.exports = router;
