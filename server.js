require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const OpenAI = require('openai');
const { createClient } = require('@supabase/supabase-js');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1',
});

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && supabaseSecretKey
  ? createClient(supabaseUrl, supabaseSecretKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'https:', 'blob:'],
      connectSrc: ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'],
      frameSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: []
    }
  }
}));
app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const generateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many generations from this connection. Please wait 15 minutes and try again.' }
});

async function requireUser(req, res, next) {
  if (!supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server yet.' });
  }
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  req.user = data.user;
  next();
}

app.get('/api/config', (_req, res) => {
  res.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
  });
});

app.get('/api/me', requireUser, async (req, res) => {
  const [{ data: profile, error: profileError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
    supabase.from('profiles').select('display_name, free_generations_used').eq('id', req.user.id).maybeSingle(),
    supabase.from('subscriptions').select('plan,status,starts_at,ends_at').eq('user_id', req.user.id).eq('status', 'active')
  ]);
  if (profileError || subscriptionError) return res.status(500).json({ error: 'Could not load your account.' });

  const now = Date.now();
  const paid = (subscriptions || []).some((item) =>
    item.plan === 'lifetime' ||
    (item.starts_at && new Date(item.starts_at).getTime() <= now &&
      item.ends_at && new Date(item.ends_at).getTime() > now)
  );
  res.json({
    user: { id: req.user.id, email: req.user.email },
    freeGenerationsUsed: profile?.free_generations_used || 0,
    freeGenerationsRemaining: paid ? null : Math.max(0, 5 - (profile?.free_generations_used || 0)),
    paid
  });
});

app.post('/api/generate', generateLimiter, requireUser, async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (prompt.length < 12) return res.status(400).json({ error: 'Please describe your website in at least 12 characters.' });
  if (prompt.length > 2500) return res.status(400).json({ error: 'Your description is too long. Please keep it under 2,500 characters.' });
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'The Groq AI service is not configured. Please contact the site owner.' });

  try {
    const [{ data: profile, error: profileError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
      supabase.from('profiles').select('free_generations_used').eq('id', req.user.id).maybeSingle(),
      supabase.from('subscriptions').select('plan,status,starts_at,ends_at').eq('user_id', req.user.id).eq('status', 'active')
    ]);
    if (profileError || subscriptionError || !profile) {
      return res.status(500).json({ error: 'Could not verify your account allowance. Please try again.' });
    }

    const now = Date.now();
    const paid = (subscriptions || []).some((item) =>
      item.plan === 'lifetime' ||
      (item.starts_at && new Date(item.starts_at).getTime() <= now &&
        item.ends_at && new Date(item.ends_at).getTime() > now)
    );
    const used = Number(profile.free_generations_used) || 0;
    if (!paid && used >= 5) {
      return res.status(403).json({ error: 'You have used all 5 free generations. Choose a plan to continue.' });
    }

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'openai/gpt-oss-120b',
      messages: [
        {
          role: 'system',
          content: [
            'You are WebGenius, an expert front-end web designer and developer.',
            'Create a polished, complete, responsive single-page website based on the user brief.',
            'Return ONLY a complete HTML document, beginning with <!doctype html>. Do not use Markdown fences or explanations.',
            'Put all CSS in a style element and all JavaScript in a script element. Do not require a build step.',
            'Use semantic HTML, accessible labels, responsive layouts, attractive typography, thoughtful spacing, and working interactions where appropriate.',
            'You may use images from images.unsplash.com with descriptive photo query parameters, but ensure the layout still works if images fail.',
            'Do not include server-side code, API keys, secrets, or requests to private/internal network addresses.',
            'Avoid external JavaScript libraries. Keep the result self-contained and suitable for preview in a sandboxed iframe.'
          ].join(' ')
        },
        { role: 'user', content: `Build this website:\n\n${prompt}` }
      ],
      max_tokens: 6500
    });

    let html = (response.choices?.[0]?.message?.content || '').trim();
    html = html.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/, '').trim();
    if (!html.toLowerCase().startsWith('<!doctype html') && !html.toLowerCase().startsWith('<html')) {
      return res.status(502).json({ error: 'The AI returned an unexpected format. Please try a more specific description.' });
    }

    if (!paid) {
      const { data: updated, error: quotaError } = await supabase
        .from('profiles')
        .update({ free_generations_used: used + 1 })
        .eq('id', req.user.id)
        .eq('free_generations_used', used)
        .select('free_generations_used')
        .maybeSingle();
      if (quotaError || !updated) {
        return res.status(409).json({ error: 'Your free allowance changed while generating. Please try again.' });
      }
    }

    const title = prompt.replace(/\s+/g, ' ').slice(0, 80) || 'My website';
    const { data: saved, error: saveError } = await supabase
      .from('websites')
      .insert({ user_id: req.user.id, title, prompt, html })
      .select('id,title,created_at')
      .single();

    if (saveError) {
      if (!paid) {
        await supabase.from('profiles')
          .update({ free_generations_used: used })
          .eq('id', req.user.id)
          .eq('free_generations_used', used + 1);
      }
      console.error('Website save error:', saveError.message);
      return res.status(500).json({ error: 'Your website was generated, but could not be saved. Please try again.' });
    }

    res.json({
      html,
      website: saved,
      freeGenerationsRemaining: paid ? null : Math.max(0, 4 - used)
    });
  } catch (error) {
    console.error('Generation error:', error?.message || error);
    const status = error?.status === 401 ? 503 : 500;
    const message = error?.status === 401
      ? 'The Groq API key was rejected. Check the Render environment variables.'
      : 'Website generation failed. Check the AI connection and try again.';
    res.status(status).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, HOST, () => {
  console.log(`WebGenius is running on http://${HOST}:${PORT}`);
});
