const dotenv = require('dotenv');
dotenv.config();

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('WARNING: Supabase URL or key not found in environment. Database operations will fail.');
}

const REST_URL = SUPABASE_URL ? SUPABASE_URL.replace(/\/$/, '') + '/rest/v1' : '';

const headers = () => ({
  'apikey': SUPABASE_KEY,
  'Authorization': 'Bearer ' + SUPABASE_KEY,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation',
});

/**
 * Query the Supabase REST API for a single table.
 * @param {string} table - table name
 * @param {object} opts - { select, filter, order, limit, single }
 * @returns {Promise<object|object[]>}
 */
async function selectFrom(table, opts = {}) {
  const params = new URLSearchParams();
  params.set('select', opts.select || '*');
  if (opts.filter) {
    for (const [key, val] of Object.entries(opts.filter)) {
      if (val === null || val === undefined) continue;
      params.set(key, `eq.${val}`);
    }
  }
  if (opts.notFilter) {
    for (const [key, val] of Object.entries(opts.notFilter)) {
      params.set(key, `neq.${val}`);
    }
  }
  if (opts.like) {
    for (const [key, val] of Object.entries(opts.like)) {
      params.set(key, `ilike.${val}`);
    }
  }
  if (opts.lt) {
    for (const [key, val] of Object.entries(opts.lt)) {
      params.set(key, `lt.${val}`);
    }
  }
  if (opts.gt) {
    for (const [key, val] of Object.entries(opts.gt)) {
      params.set(key, `gt.${val}`);
    }
  }
  if (opts.order) params.set('order', opts.order);
  if (opts.limit) params.set('limit', String(opts.limit));

  const url = `${REST_URL}/${table}?${params.toString()}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase SELECT ${table} failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function insertInto(table, data) {
  const url = `${REST_URL}/${table}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...headers(), 'Prefer': 'return=representation' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase INSERT ${table} failed (${res.status}): ${body}`);
  }
  const rows = await res.json();
  return rows[0];
}

async function updateTable(table, filter, data) {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(filter)) {
    params.set(key, `eq.${val}`);
  }
  const url = `${REST_URL}/${table}?${params.toString()}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { ...headers(), 'Prefer': 'return=representation' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase UPDATE ${table} failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function deleteFrom(table, filter) {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(filter)) {
    params.set(key, `eq.${val}`);
  }
  const url = `${REST_URL}/${table}?${params.toString()}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: headers(),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase DELETE ${table} failed (${res.status}): ${body}`);
  }
  return res.json();
}

/**
 * Execute a raw SQL query via Supabase RPC.
 * Falls back gracefully if the RPC function is not available.
 */
async function rpc(fnName, params = {}) {
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fnName}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function initDatabase() {
  console.log('Using Supabase database at', SUPABASE_URL);
}

module.exports = {
  pool: { selectFrom, insertInto, updateTable, deleteFrom, rpc },
  initDatabase,
  selectFrom,
  insertInto,
  updateTable,
  deleteFrom,
  rpc,
};
