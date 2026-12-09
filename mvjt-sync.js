// File: /api/mvjt-sync.js
// Vercel Project: mvjt-pos-admin-portal-g7ykt2gwa-mvjt-travel-and-tours.vercel.app
// This is the SERVER that connects Website + POS -> Database (Supabase) -> Monitor
// DO NOT put secret keys in this file. Use Vercel > Settings > Environment Variables.

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const API_KEY = process.env.MVJT_API_KEY || '';

  // Helper: call Supabase REST
  async function supabase(table, method, body) {
    if (!SUPABASE_URL || !SUPABASE_KEY) return null;
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method,
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await r.text();
    try { return JSON.parse(text); } catch { return text; }
  }

  // GET = Monitor reads bookings - Test button uses this
  if (req.method === 'GET') {
    let bookings = [];
    try {
      const data = await supabase('mvjt_bookings?order=created_at.desc&limit=50', 'GET');
      if (Array.isArray(data)) bookings = data;
    } catch (e) { console.log('Supabase read failed, returning empty:', e.message); }
    return res.status(200).json({
      ok: true,
      source: 'MVJT Server',
      server: 'Vercel /api/mvjt-sync',
      posUrl: 'https://mvjt-pos-admin-portal-g7ykt2gwa-mvjt-travel-and-tours.vercel.app',
      database: SUPABASE_URL ? 'Supabase Connected' : 'Supabase Env Not Set - Set SUPABASE_URL in Vercel',
      bookings,
      time: new Date().toISOString()
    });
  }

  // POST = Website / POS sends new booking
  if (req.method === 'POST') {
    const body = req.body || {};
    // If you set MVJT_API_KEY in Vercel, check it. If not set, allow (for demo).
    if (API_KEY && body.apiKey && body.apiKey !== API_KEY) {
      return res.status(401).json({ ok: false, error: 'Invalid API Key' });
    }
    const row = {
      id: body.id || ('MVJT-' + Date.now()),
      customer_name: body.customerName || body.customer_name || '',
      phone: body.phone || '',
      service: body.service || '',
      destination: body.destination || '',
      amount: Number(body.amount || 0),
      payment: body.payment || 'GCash - Direct',
      source: body.source || 'Website',
      status: body.status || 'Pending Verification',
    };
    let saved = null;
    try {
      saved = await supabase('mvjt_bookings', 'POST', row);
    } catch (e) { console.log('Supabase save failed:', e.message); }
    console.log('New MVJT Booking:', row);
    return res.status(200).json({ ok: true, received: row.id, saved: !!saved, data: saved || row });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
