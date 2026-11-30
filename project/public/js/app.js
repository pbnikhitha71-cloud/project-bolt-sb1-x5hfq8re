const API = (() => {
  const BASE = '/api';

  async function request(url, options = {}) {
    const res = await fetch(BASE + url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      credentials: 'same-origin',
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }

    return data;
  }

  async function upload(url, formData) {
    const res = await fetch(BASE + url, {
      method: 'POST',
      body: formData,
      credentials: 'same-origin',
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || 'Upload failed');
    }

    return data;
  }

  return {
    get: (url) => request(url, { method: 'GET' }),
    post: (url, body) => request(url, { method: 'POST', body: JSON.stringify(body) }),
    put: (url, body) => request(url, { method: 'PUT', body: JSON.stringify(body) }),
    del: (url) => request(url, { method: 'DELETE' }),
    upload,
  };
})();

const Toast = {
  show(message, type = 'success', duration = 3000) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s reverse';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },
};

const Auth = {
  async check() {
    try {
      const data = await API.get('/auth/me');
      return data.user;
    } catch {
      return null;
    }
  },

  async requireRole(roles) {
    const user = await this.check();
    if (!user) {
      window.location.href = '/login.html';
      return null;
    }
    if (roles && !roles.includes(user.role)) {
      window.location.href = '/login.html';
      return null;
    }
    return user;
  },

  async logout() {
    try {
      await API.post('/auth/logout');
    } catch (e) {
      // ignore
    }
    window.location.href = '/login.html';
  },
};

const UI = {
  formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  },

  formatDateTime(dateStr, timeStr) {
    const date = new Date(`${dateStr}T${timeStr || '00:00'}`);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  },

  timeAgo(dateStr) {
    const now = new Date();
    const then = new Date(dateStr);
    const diff = (now - then) / 1000;

    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return this.formatDate(dateStr);
  },

  getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  },

  badge(status) {
    const classes = {
      'Pending': 'badge-pending',
      'In Progress': 'badge-progress',
      'Resolved': 'badge-resolved',
      'Approved': 'badge-approved',
      'Rejected': 'badge-rejected',
      'open': 'badge-open',
      'closed': 'badge-closed',
    };
    return `<span class="badge ${classes[status] || 'badge-pending'}">${status}</span>`;
  },

  escape(text) {
    if (text == null) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  showLoading(container) {
    if (typeof container === 'string') container = document.querySelector(container);
    if (container) container.innerHTML = '<div class="loading-container"><div class="spinner"></div></div>';
  },

  showEmpty(container, icon, title, message) {
    if (typeof container === 'string') container = document.querySelector(container);
    if (container) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon}</div><h4>${title}</h4><p>${message}</p></div>`;
    }
  },
};

const Modal = {
  open(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
  },
  close(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  },
  closeAll() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
  },
};

document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('active');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') Modal.closeAll();
});

const Sidebar = {
  init(role) {
    const sidebarHTML = `
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-header">
          <div class="logo-icon">U</div>
          <span>UniSphere</span>
        </div>
        <nav class="sidebar-nav">
          ${this.getNavForRole(role)}
        </nav>
        <div class="sidebar-footer">
          <div class="sidebar-user">
            <div class="sidebar-user-avatar" id="sidebar-avatar">?</div>
            <div class="sidebar-user-info">
              <div class="name" id="sidebar-name">Loading...</div>
              <div class="role" id="sidebar-role">user</div>
            </div>
          </div>
        </div>
      </aside>
    `;

    const existing = document.getElementById('sidebar');
    if (!existing) {
      document.body.insertAdjacentHTML('afterbegin', sidebarHTML);
    }

    this.bindMobile();
  },

  getNavForRole(role) {
    const item = (href, icon, label) =>
      `<a href="${href}" class="${window.location.pathname.includes(href) ? 'active' : ''}"><span class="nav-icon">${icon}</span> ${label}</a>`;

    if (role === 'student') {
      return `
        <div class="nav-section">
          <div class="nav-section-title">Main</div>
          ${item('/student/dashboard.html', '⬢', 'Dashboard')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Services</div>
          ${item('/student/complaints.html', '⚠', 'Complaints')}
          ${item('/student/lost-found.html', '🔍', 'Lost & Found')}
          ${item('/student/bookings.html', '📅', 'Bookings')}
          ${item('/student/events.html', '🎉', 'Events')}
          ${item('/student/announcements.html', '📢', 'Announcements')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Account</div>
          ${item('/student/profile.html', '👤', 'My Profile')}
          <a href="#" onclick="Auth.logout(); return false;"><span class="nav-icon">⏻</span> Logout</a>
        </div>
      `;
    }

    if (role === 'faculty') {
      return `
        <div class="nav-section">
          <div class="nav-section-title">Main</div>
          ${item('/faculty/dashboard.html', '⬢', 'Dashboard')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Tasks</div>
          ${item('/faculty/complaints.html', '⚠', 'My Complaints')}
          ${item('/faculty/bookings.html', '📅', 'Bookings')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Account</div>
          ${item('/faculty/profile.html', '👤', 'My Profile')}
          <a href="#" onclick="Auth.logout(); return false;"><span class="nav-icon">⏻</span> Logout</a>
        </div>
      `;
    }

    if (role === 'admin') {
      return `
        <div class="nav-section">
          <div class="nav-section-title">Main</div>
          ${item('/admin/dashboard.html', '⬢', 'Dashboard')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Management</div>
          ${item('/admin/users.html', '👥', 'Users')}
          ${item('/admin/complaints.html', '⚠', 'Complaints')}
          ${item('/admin/lost-found.html', '🔍', 'Lost & Found')}
          ${item('/admin/bookings.html', '📅', 'Bookings')}
          ${item('/admin/events.html', '🎉', 'Events')}
          ${item('/admin/announcements.html', '📢', 'Announcements')}
        </div>
        <div class="nav-section">
          <div class="nav-section-title">Account</div>
          ${item('/admin/profile.html', '👤', 'My Profile')}
          <a href="#" onclick="Auth.logout(); return false;"><span class="nav-icon">⏻</span> Logout</a>
        </div>
      `;
    }
    return '';
  },

  bindMobile() {
    const toggle = document.querySelector('.mobile-menu-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.toggle('open');
      });
    }
  },

  setUserInfo(user) {
    const nameEl = document.getElementById('sidebar-name');
    const avatarEl = document.getElementById('sidebar-avatar');
    const roleEl = document.getElementById('sidebar-role');
    if (nameEl) nameEl.textContent = user.full_name;
    if (avatarEl) avatarEl.textContent = UI.getInitials(user.full_name);
    if (roleEl) roleEl.textContent = user.role;
  },
};

const Topbar = {
  init(title) {
    const topbarHTML = `
      <header class="topbar">
        <button class="mobile-menu-toggle">☰</button>
        <h1>${title}</h1>
        <div class="topbar-actions">
          <a href="#" onclick="Auth.logout(); return false;" class="btn btn-ghost btn-sm">Logout</a>
        </div>
      </header>
    `;
    const existing = document.querySelector('.topbar');
    if (!existing) {
      const main = document.querySelector('.main-content');
      if (main) main.insertAdjacentHTML('afterbegin', topbarHTML);
    }
  },
};
