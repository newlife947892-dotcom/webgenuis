require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const OpenAI = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1',
});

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
      connectSrc: ["'self'"],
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

app.post('/api/generate', generateLimiter, async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (prompt.length < 12) {
    return res.status(400).json({ error: 'Please describe your website in at least 12 characters.' });
  }
  if (prompt.length > 2500) {
    return res.status(400).json({ error: 'Your description is too long. Please keep it under 2,500 characters.' });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: 'The AI service is not configured yet. Add OPENAI_API_KEY to your environment variables and restart WebGenius.' });
  }

  try {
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
        {
          role: 'user',
          content: `Build this website:\n\n${prompt}`
        }
      ],
      max_tokens: 6500
    });

    let html = (response.choices?.[0]?.message?.content || '').trim();
    html = html.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/, '').trim();
    if (!html.toLowerCase().startsWith('<!doctype html') && !html.toLowerCase().startsWith('<html')) {
      return res.status(502).json({ error: 'The AI returned an unexpected format. Please try a more specific description.' });
    }
    res.json({ html });
  } catch (error) {
    console.error('Generation error:', error?.message || error);
    const status = error?.status === 401 ? 503 : 500;
    const message = error?.status === 401
      ? 'The API key was rejected. Check your environment variable configuration.'
      : 'Website generation failed. Check your API connection and try again.';
    res.status(status).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, HOST, () => {
  console.log(`WebGenius is running on http://${HOST}:${PORT}`);
});
