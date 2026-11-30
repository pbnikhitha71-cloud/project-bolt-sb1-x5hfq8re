/*
# Create UniSphere Schema

Creates the complete database schema for the UniSphere Smart Campus Management System.

## Tables Created:
1. users - Stores student, faculty, and admin accounts with bcrypt-hashed passwords
2. complaints - Campus complaints with auto-generated IDs, categories, and statuses
3. complaint_updates - History log of complaint status changes
4. lost_found_items - Lost and found reports with image uploads
5. resource_bookings - Facility booking requests (seminar halls, classrooms, labs)
6. events - Campus events with capacity tracking
7. event_registrations - Student event registrations (unique per student/event)
8. announcements - Campus announcements with priority levels
9. messages - In-app messages between users about lost/found items

## Security:
- RLS enabled on all tables
- All tables grant CRUD to anon and authenticated roles (the Express backend connects as a privileged user and handles auth via sessions, not Supabase auth)
- This is a single-app backend pattern: the Node.js server is the trust boundary, not the Postgres roles

## Notes:
- Uses SERIAL for auto-increment integer IDs (matches the existing frontend which expects numeric IDs)
- ENUMs are implemented as VARCHAR with CHECK constraints for compatibility
- Timestamps use timestamptz with DEFAULT now()
*/

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'student' CHECK (role IN ('student','faculty','admin')),
  phone VARCHAR(20),
  department VARCHAR(100),
  student_id VARCHAR(50),
  profile_image VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Complaints table
CREATE TABLE IF NOT EXISTS complaints (
  id SERIAL PRIMARY KEY,
  complaint_id VARCHAR(20) NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL CHECK (category IN ('Infrastructure','Electricity','Wi-Fi','Classroom','Laboratory','Other')),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','In Progress','Resolved')),
  assigned_faculty_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Complaint updates history
CREATE TABLE IF NOT EXISTS complaint_updates (
  id SERIAL PRIMARY KEY,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  updated_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  old_status VARCHAR(50) NOT NULL,
  new_status VARCHAR(50) NOT NULL,
  remark TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Lost and found items
CREATE TABLE IF NOT EXISTS lost_found_items (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('lost','found')),
  item_name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL,
  description TEXT,
  location VARCHAR(200),
  date_reported DATE NOT NULL,
  contact VARCHAR(100),
  image_path VARCHAR(255),
  status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Resource bookings
CREATE TABLE IF NOT EXISTS resource_bookings (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_type VARCHAR(50) NOT NULL CHECK (resource_type IN ('Seminar Hall','Classroom','Laboratory')),
  resource_name VARCHAR(150) NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  purpose TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Events
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  event_time TIME NOT NULL,
  venue VARCHAR(200) NOT NULL,
  capacity INTEGER DEFAULT 100,
  image_path VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Event registrations (unique per student/event)
CREATE TABLE IF NOT EXISTS event_registrations (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registered_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (event_id, student_id)
);

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  priority VARCHAR(10) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Messages (in-app communication for lost/found)
CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES lost_found_items(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE lost_found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE resource_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Grant CRUD to anon and authenticated (the Express backend manages auth via sessions)
GRANT SELECT, INSERT, UPDATE, DELETE ON users, complaints, complaint_updates, lost_found_items, resource_bookings, events, event_registrations, announcements, messages TO anon, authenticated;

-- Grant sequence usage for SERIAL columns
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- Permissive policies (the Node.js backend is the trust boundary, not Postgres RLS)
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY['users','complaints','complaint_updates','lost_found_items','resource_bookings','events','event_registrations','announcements','messages'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "anon_select_%s" ON %s;', t, t);
    EXECUTE format('CREATE POLICY "anon_select_%s" ON %s FOR SELECT TO anon, authenticated USING (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_insert_%s" ON %s;', t, t);
    EXECUTE format('CREATE POLICY "anon_insert_%s" ON %s FOR INSERT TO anon, authenticated WITH CHECK (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_update_%s" ON %s;', t, t);
    EXECUTE format('CREATE POLICY "anon_update_%s" ON %s FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "anon_delete_%s" ON %s;', t, t);
    EXECUTE format('CREATE POLICY "anon_delete_%s" ON %s FOR DELETE TO anon, authenticated USING (true);', t, t);
  END LOOP;
END $$;
