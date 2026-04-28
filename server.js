// Morse export — standalone runtime server.
// Serves the exported app at / and provides the runtime API at /api/runtime/*.
// Persistence is a local data.json file in the same folder.
//
// Run:        npm install && node server.js
// Configure:  copy .env.example to .env and fill in keys (optional, for email/AI).
// Hosting:    works locally, on Docker, Render, Railway, Fly.io, any Node host.

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

try { require('dotenv').config(); } catch {} // optional — only loaded if installed

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const MAX_PAYLOAD = 200_000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

let db = {};
try {
  if (fs.existsSync(DATA_FILE)) db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
} catch (e) {
  console.warn('[runtime] could not load', DATA_FILE, '-', e.message);
  db = {};
}

let saveTimer = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    // Atomic write — write to temp file then rename, so a crash mid-write
    // can never leave data.json half-written or corrupted.
    const tmp = DATA_FILE + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
      fs.renameSync(tmp, DATA_FILE);
    } catch (e) {
      console.error('[runtime] persist failed:', e.message);
      try { fs.unlinkSync(tmp); } catch {}
    }
  }, 100);
}

const safeCol = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(s);
const safeId  = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
const getCol  = (name) => (db[name] || (db[name] = []));
const wrap    = (item) => ({ id: item.id, _internalId: item.id, data: item.data, createdAt: item.createdAt, updatedAt: item.updatedAt });

// CORS preflight for any runtime route.
app.options('/api/runtime/*', cors());

// The exported HTML's RUNTIME_BASE is rewritten at export time to '/api/runtime'.
// Generated apps then call /api/runtime/db/:collection. We accept BOTH that
// shape and the original /api/runtime/:projectId/:token/db/... shape so any
// HTML that was exported with absolute URLs still works if pointed back here.
const dbBase = ['/api/runtime/db', '/api/runtime/:projectId/:token/db'];

for (const base of dbBase) {
  app.get(base + '/:collection', (req, res) => {
    if (!safeCol(req.params.collection)) return res.status(400).json({ error: 'Invalid collection' });
    res.json({ items: getCol(req.params.collection).map(wrap) });
  });

  app.get(base + '/:collection/:itemId', (req, res) => {
    if (!safeCol(req.params.collection) || !safeId(req.params.itemId)) return res.status(400).json({ error: 'Invalid params' });
    const item = getCol(req.params.collection).find((x) => x.id === req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json(wrap(item));
  });

  app.post(base + '/:collection', (req, res) => {
    if (!safeCol(req.params.collection)) return res.status(400).json({ error: 'Invalid collection' });
    const body = req.body || {};
    if (JSON.stringify(body).length > MAX_PAYLOAD) return res.status(413).json({ error: 'Payload too large' });
    const id = (typeof body.id === 'string' && safeId(body.id)) ? body.id : randomUUID();
    const col = getCol(req.params.collection);
    const idx = col.findIndex((x) => x.id === id);
    const now = new Date().toISOString();
    const item = idx >= 0
      ? Object.assign(col[idx], { data: body, updatedAt: now })
      : { id, data: body, createdAt: now, updatedAt: now };
    if (idx < 0) col.push(item);
    persist();
    res.json(wrap(item));
  });

  app.put(base + '/:collection/:itemId', (req, res) => {
    if (!safeCol(req.params.collection) || !safeId(req.params.itemId)) return res.status(400).json({ error: 'Invalid params' });
    const body = req.body || {};
    if (JSON.stringify(body).length > MAX_PAYLOAD) return res.status(413).json({ error: 'Payload too large' });
    const col = getCol(req.params.collection);
    const idx = col.findIndex((x) => x.id === req.params.itemId);
    const now = new Date().toISOString();
    const item = idx >= 0
      ? Object.assign(col[idx], { data: body, updatedAt: now })
      : { id: req.params.itemId, data: body, createdAt: now, updatedAt: now };
    if (idx < 0) col.push(item);
    persist();
    res.json(wrap(item));
  });

  app.patch(base + '/:collection/:itemId', (req, res) => {
    if (!safeCol(req.params.collection) || !safeId(req.params.itemId)) return res.status(400).json({ error: 'Invalid params' });
    const body = req.body || {};
    const col = getCol(req.params.collection);
    const idx = col.findIndex((x) => x.id === req.params.itemId);
    const now = new Date().toISOString();
    if (idx < 0) {
      col.push({ id: req.params.itemId, data: body, createdAt: now, updatedAt: now });
    } else {
      const prev = col[idx].data;
      col[idx].data = (prev && typeof prev === 'object' && !Array.isArray(prev) && body && typeof body === 'object')
        ? Object.assign({}, prev, body)
        : body;
      col[idx].updatedAt = now;
    }
    persist();
    res.json(wrap(col[idx >= 0 ? idx : col.length - 1]));
  });

  app.delete(base + '/:collection/:itemId', (req, res) => {
    if (!safeCol(req.params.collection) || !safeId(req.params.itemId)) return res.status(400).json({ error: 'Invalid params' });
    const col = getCol(req.params.collection);
    const idx = col.findIndex((x) => x.id === req.params.itemId);
    if (idx < 0) return res.status(404).json({ error: 'Not found' });
    col.splice(idx, 1);
    persist();
    res.json({ ok: true });
  });

  app.delete(base + '/:collection', (req, res) => {
    if (!safeCol(req.params.collection)) return res.status(400).json({ error: 'Invalid collection' });
    db[req.params.collection] = [];
    persist();
    res.json({ ok: true });
  });
}

// Email proxy — optional, requires RESEND_API_KEY in env.
const emailHandler = async (req, res) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Email is not configured. Set RESEND_API_KEY in your environment to enable.' });
  try {
    const { to, subject, html, text, from } = req.body || {};
    if (!to || !subject || (!html && !text)) return res.status(400).json({ error: 'Missing required fields: to, subject, and html or text' });
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: from || process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: Array.isArray(to) ? to : [to],
        subject: String(subject),
        ...(html ? { html: String(html) } : { text: String(text) }),
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: j?.message || 'Email provider error' });
    res.json({ ok: true, id: j.id, provider: 'resend' });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to send email' });
  }
};
app.post('/api/runtime/email/send', emailHandler);
app.post('/api/runtime/:projectId/:token/email/send', emailHandler);

// AI proxy — optional, requires GEMINI_API_KEY in env.
const aiHandler = async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI is not configured. Set GEMINI_API_KEY in your environment to enable.' });
  try {
    const { messages, prompt, model: requestedModel } = req.body || {};
    const userText = (typeof prompt === 'string' && prompt)
      ? prompt
      : Array.isArray(messages)
      ? messages.map((m) => m.role + ': ' + m.content).join('\n\n')
      : null;
    if (!userText) return res.status(400).json({ error: "Missing 'prompt' or 'messages'" });
    if (userText.length > 20_000) return res.status(413).json({ error: 'Prompt too large (max 20k chars)' });
    const modelName = (requestedModel === 'powerful' || requestedModel === 'pro')
      ? 'gemini-2.5-pro'
      : 'gemini-2.5-flash';
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelName + ':generateContent?key=' + apiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: userText }] }] }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: j?.error?.message || 'AI provider error' });
    const reply = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    res.json({ reply, model: modelName, provider: 'gemini' });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to call AI' });
  }
};
app.post('/api/runtime/ai/chat', aiHandler);
app.post('/api/runtime/:projectId/:token/ai/chat', aiHandler);

// Static file serving — serves index.html and any assets in the same folder.
app.use(express.static(__dirname, { extensions: ['html'], index: 'index.html' }));

// SPA fallback — every unknown route serves index.html so client routing works.
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log('Morse app running at http://localhost:' + PORT);
  console.log('Data persists to:', DATA_FILE);
  console.log('Email enabled:', !!process.env.RESEND_API_KEY);
  console.log('AI enabled:', !!process.env.GEMINI_API_KEY);
});
