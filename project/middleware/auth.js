function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'You must be logged in to access this resource.' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({ error: 'You must be logged in.' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

const requireStudent = requireRole('student');
const requireFaculty = requireRole('faculty');
const requireAdmin = requireRole('admin');
const requireStudentOrFaculty = requireRole('student', 'faculty');

module.exports = { requireAuth, requireRole, requireStudent, requireFaculty, requireAdmin, requireStudentOrFaculty };
