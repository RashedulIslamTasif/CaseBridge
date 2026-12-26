function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskANumber(aNum) {
  if (!aNum) return 'N/A';
  const s = String(aNum);
  if (s.length <= 3) return s;
  return `***-${s.slice(-3)}`;
}

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/app', label: 'Dashboard' },
  { href: '/app/intake', label: 'Intake' },
  { href: '/app/deadlines', label: 'Deadlines' },
  { href: '/app/cases/C-101/evidence', label: 'Evidence (C-101)' },
  { href: '/app/cases/C-101/forms', label: 'Forms (C-101)' },
  { href: '/app/interview', label: 'Interview' },
  { href: '/app/messages', label: 'Messages' },
  { href: '/demo-client', label: 'Client Portal' },
  { href: '/admin', label: 'Admin' },
  { href: '/admin/approvals', label: 'Approvals' },
  { href: '/features', label: 'Features' },
  { href: '/audit', label: 'Audit & Tests' },
  { href: '/security', label: 'Security' },
  { href: '/data', label: 'Data' },
  { href: '/architecture', label: 'Architecture' },
  { href: '/responsible-ai', label: 'Responsible AI' },
  { href: '/presentation', label: 'Presentation' },
  { href: '/pitchdeck', label: 'Business' },
  { href: '/launch', label: 'Launch' },
  { href: '/status', label: 'Status' }
];

const ROLES = ['attorney', 'paralegal', 'firm_admin', 'client', 'auditor', 'platform_admin'];

function renderPage({ title, activePath, role, firmName, csrfToken, aiMode, content }) {
  const navHtml = NAV_LINKS.map((l) => {
    const isActive = activePath === l.href ? 'active' : '';
    return `<a href="${l.href}" class="${isActive}">${esc(l.label)}</a>`;
  }).join('');

  const roleOptions = ROLES.map((r) => `<option value="${r}" ${r === role ? 'selected' : ''}>${r}</option>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)} | CaseBridge (Synthetic Demo)</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <div class="demo-banner no-print">
    <div><span class="badge">DEMO MODE</span> Demo mode - synthetic data only. Assists licensed practitioners; never gives legal advice or decides eligibility.</div>
    <div>Firm: <strong>${esc(firmName)}</strong> | Mode: <strong>${esc(aiMode)}</strong></div>
  </div>
  <header class="site-header no-print">
    <div class="header-top">
      <div class="brand">CaseBridge <span class="pill info">${esc(role)}</span></div>
      <div class="role-switcher">
        <span>Quick demo:</span>
        <a class="btn btn-sm" href="/demo-user">Attorney</a>
        <a class="btn btn-sm" href="/demo-admin">Admin</a>
        <a class="btn btn-sm" href="/demo-client">Client</a>
        <form method="POST" action="/switch-role" style="display:inline-flex; gap:4px; align-items:center;">
          <input type="hidden" name="_csrf" value="${esc(csrfToken)}">
          <input type="hidden" name="redirect_to" value="${esc(activePath)}">
          <select name="role" aria-label="Switch Role" style="width:auto; padding:4px 8px; font-size:12px;">${roleOptions}</select>
          <button type="submit" class="btn btn-sm">Switch</button>
        </form>
      </div>
    </div>
    <nav class="main-nav" aria-label="Primary Navigation">
      ${navHtml}
    </nav>
  </header>
  <main class="container">
    ${content}
  </main>
  <div id="guided-tour" class="tour-overlay no-print" style="display:none;" role="dialog" aria-label="Guided Tour">
    <strong class="tour-title"></strong>
    <p class="tour-body" style="margin:6px 0;"></p>
    <div class="tour-actions">
      <span class="tour-count" style="font-size:12px; color:#cbd5e1;"></span>
      <div>
        <button type="button" class="secondary" data-tour-prev>Back</button>
        <button type="button" data-tour-next>Next</button>
        <button type="button" class="secondary" data-tour-close>Close</button>
      </div>
    </div>
  </div>
  <script src="/app.js"></script>
</body>
</html>`;
}

module.exports = { renderPage, esc, maskANumber };
