const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { db } = require('./db');
const { renderPage } = require('./views/layout');
const { router: appRoutes } = require('./routes/appRoutes');
const { router: adminAndDocsRoutes } = require('./routes/adminAndDocsRoutes');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function createApp() {
  db.init();

  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"]
      }
    }
  }));

  app.use(rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.use(cookieParser(SESSION_SECRET));
  app.use(express.urlencoded({ extended: false, limit: '30kb' }));
  app.use(express.json({ limit: '30kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Session, role, tenant, and CSRF middleware (no login wall)
  app.use((req, res, next) => {
    req.firmId = 'FIRM-1';
    const validRoles = ['attorney', 'paralegal', 'firm_admin', 'client', 'auditor', 'platform_admin'];
    const cookieRole = req.cookies?.cb_role;
    req.userRole = validRoles.includes(cookieRole) ? cookieRole : 'attorney';
    req.sessionId = req.cookies?.cb_sid || 'demo-anon';

    let csrfToken = req.cookies?.cb_csrf;
    if (!csrfToken) {
      csrfToken = crypto.randomBytes(16).toString('hex');
      if (req.method === 'GET') {
        res.cookie('cb_csrf', csrfToken, { httpOnly: true, sameSite: 'lax' });
      }
    }
    req.csrfToken = csrfToken;

    if (req.method === 'POST') {
      const submitted = req.body?._csrf || req.headers['x-csrf-token'];
      const cookieTok = req.cookies?.cb_csrf;
      if (!cookieTok || !submitted || submitted !== cookieTok) {
        return res.status(403).send('Invalid or missing CSRF token. Please refresh and try again.');
      }
    }

    res.renderPageHtml = (targetRes, opts) => {
      const firm = db.getFirm(req.firmId);
      const aiMode = db.getSetting(req.firmId, 'ai_mode', 'rules') === 'ai' && process.env.GEMINI_API_KEY
        ? 'AI mode (Gemini)'
        : 'Rules mode';
      const html = renderPage({
        title: opts.title,
        activePath: opts.activePath,
        role: opts.roleOverride || req.userRole,
        firmName: firm?.name || 'Demo Immigration Law Group - synthetic',
        csrfToken: req.csrfToken,
        aiMode,
        content: opts.content
      });
      targetRes.status(200).type('html').send(html);
    };

    next();
  });

  app.post('/switch-role', (req, res) => {
    const validRoles = ['attorney', 'paralegal', 'firm_admin', 'client', 'auditor', 'platform_admin'];
    const role = validRoles.includes(req.body.role) ? req.body.role : 'attorney';
    res.cookie('cb_role', role, { httpOnly: true, sameSite: 'lax' });
    const dest = String(req.body.redirect_to || '/app');
    res.redirect(dest.startsWith('/') ? dest : '/app');
  });

  app.use('/', appRoutes);
  app.use('/', adminAndDocsRoutes);

  app.use((err, _req, res, _next) => {
    console.error('[CaseBridge Error]', err.message);
    res.status(500).send('Internal server error.');
  });

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`CaseBridge listening on http://localhost:${port} (NODE_ENV=${process.env.NODE_ENV || 'development'}, db=${db.backend})`);
  });
}

module.exports = { createApp };
