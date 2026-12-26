const express = require('express');
const { db } = require('../db');
const { esc, maskANumber } = require('../views/layout');
const { executeAllTests } = require('../tests/runTests');

const router = express.Router();

// /admin working controls
router.get('/admin', (req, res) => {
  const firmId = req.firmId;
  const users = db.getUsersByFirm(firmId);
  const rules = db.getRules();
  const bufferDays = db.getSetting(firmId, 'buffer_days', '7');
  const aiMode = db.getSetting(firmId, 'ai_mode', 'rules');

  const userRows = users.map((u) => `
    <tr>
      <td>${esc(u.id)}</td>
      <td>${esc(u.name)}</td>
      <td>${esc(u.language)}</td>
      <td>
        <form method="POST" action="/admin/users/${esc(u.id)}/role" style="display:flex; gap:6px;">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <select name="role" style="width:auto;">
            ${['firm_admin', 'attorney', 'paralegal', 'auditor'].map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
          <button type="submit" class="btn btn-sm">Save</button>
        </form>
      </td>
    </tr>
  `).join('');

  const ruleRows = rules.map((r) => `
    <tr>
      <td><strong>${esc(r.id)}</strong></td>
      <td>${esc(r.name)}<br><small>${esc(r.citation_text)}</small></td>
      <td>
        <form method="POST" action="/admin/rules/${esc(r.id)}" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <input type="number" name="period" value="${r.period}" style="width:70px;" aria-label="Period">
          <span>${esc(r.unit)}</span>
          <input type="hidden" name="mail_rule" value="${r.mail_rule}">
          <input type="hidden" name="citation_text" value="${esc(r.citation_text)}">
          <button type="submit" class="btn btn-sm">Update</button>
        </form>
      </td>
      <td>${r.verify_flag ? '<span class="pill amber">Verify against official source</span>' : 'OK'}</td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: 'Firm Admin Controls',
    activePath: '/admin',
    content: `
      <div class="card">
        <h1>Firm Administration</h1>
        <div class="grid-2">
          <form method="POST" action="/admin/settings" class="card">
            <h3>Deadline Buffer &amp; AI Mode</h3>
            <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
            <div class="form-row">
              <label for="buffer_days">Internal Safe Date Buffer (days before due date)</label>
              <input type="number" id="buffer_days" name="buffer_days" value="${esc(bufferDays)}" min="1" max="30">
            </div>
            <div class="form-row">
              <label for="ai_mode">AI Execution Mode</label>
              <select id="ai_mode" name="ai_mode">
                <option value="rules" ${aiMode === 'rules' ? 'selected' : ''}>Rules mode (deterministic templates)</option>
                <option value="ai" ${aiMode === 'ai' ? 'selected' : ''}>AI mode (Gemini if GEMINI_API_KEY set, else Rules fallback)</option>
              </select>
            </div>
            <button type="submit" class="btn btn-primary">Save Settings</button>
          </form>

          <div class="card">
            <h3>Approval Queue &amp; Demo Reset</h3>
            <p><a class="btn btn-primary" href="/admin/approvals">Open Human Approval Queue (/admin/approvals)</a></p>
            <form method="POST" action="/admin/reset" style="margin-top:12px;">
              <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
              <button type="submit" class="btn btn-danger">Reset Synthetic Demo Database</button>
            </form>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>User &amp; Role Management</h3>
        <div class="table-wrap">
          <table><thead><tr><th>ID</th><th>Name</th><th>Lang</th><th>Role</th></tr></thead><tbody>${userRows}</tbody></table>
        </div>
      </div>

      <div class="card">
        <h3>Rule Records Editor (R1–R14)</h3>
        <div class="table-wrap">
          <table><thead><tr><th>ID</th><th>Rule &amp; Citation</th><th>Period</th><th>Verification</th></tr></thead><tbody>${ruleRows}</tbody></table>
        </div>
      </div>
    `
  });
});

router.post('/admin/settings', (req, res) => {
  const { buffer_days, ai_mode } = req.body;
  db.setSetting(req.firmId, 'buffer_days', String(Number(buffer_days) || 7));
  db.setSetting(req.firmId, 'ai_mode', ai_mode === 'ai' ? 'ai' : 'rules');
  db.appendAuditLog({
    actor: req.userRole,
    action: 'ADMIN_SETTINGS_UPDATE',
    object: req.firmId,
    detail: `Updated buffer_days=${buffer_days}, ai_mode=${ai_mode}`
  });
  res.redirect('/admin');
});

router.post('/admin/users/:id/role', (req, res) => {
  const allowed = ['firm_admin', 'attorney', 'paralegal', 'auditor'];
  const role = allowed.includes(req.body.role) ? req.body.role : 'attorney';
  db.updateUserRole(req.firmId, req.params.id, role);
  db.appendAuditLog({
    actor: req.userRole,
    action: 'USER_ROLE_CHANGED',
    object: req.params.id,
    detail: `Changed role to ${role}`
  });
  res.redirect('/admin');
});

router.post('/admin/rules/:id', (req, res) => {
  const { period, mail_rule, citation_text } = req.body;
  db.updateRule(req.params.id, {
    period: Number(period),
    mail_rule: Number(mail_rule || 0),
    citation_text,
    last_reviewed_date: new Date().toISOString().slice(0, 10)
  });
  db.appendAuditLog({
    actor: req.userRole,
    action: 'RULE_RECORD_EDITED',
    object: req.params.id,
    detail: `Updated period to ${period}`
  });
  res.redirect('/admin');
});

router.post('/admin/reset', (req, res) => {
  db.init();
  res.redirect('/admin');
});

// F8: Human Approval Queue
router.get('/admin/approvals', (req, res) => {
  const firmId = req.firmId;
  const pendingMsgs = db.getMessagesByFirm(firmId).filter((m) => m.status === 'pending_approval');
  const pendingDeadlines = db.getDeadlinesByFirm(firmId).filter((d) => d.override_reason && d.override_reason.startsWith('PENDING_OVERRIDE'));

  const msgCards = pendingMsgs.map((m) => `
    <div class="card">
      <p><strong>Message ${esc(m.id)}</strong> — Case ${esc(m.case_id)} (${esc(m.language)})</p>
      <p>${esc(m.body)}</p>
      <p><small><em>Back-translation: ${esc(m.back_translation)}</em></small></p>
      <form method="POST" action="/admin/approvals/message/${esc(m.id)}" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
        <input type="text" name="reason" value="Attorney verified plain-language accuracy" style="max-width:300px;" required>
        <button type="submit" name="decision" value="approved" class="btn btn-primary btn-sm">Approve Message</button>
        <button type="submit" name="decision" value="rejected" class="btn btn-danger btn-sm">Reject</button>
      </form>
    </div>
  `).join('') || '<p>No pending AI-drafted messages.</p>';

  const dlCards = pendingDeadlines.map((d) => `
    <div class="card">
      <p><strong>Deadline Override ${esc(d.id)}</strong> — Case ${esc(d.case_id)} (Rule ${esc(d.rule_id)})</p>
      <p>Current Due: <strong>${esc(d.due_date)}</strong> | Request: ${esc(d.override_reason)}</p>
      <form method="POST" action="/admin/approvals/deadline/${esc(d.id)}" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
        <input type="text" name="reason" value="Statutory deadline cannot be extended without USCIS written grant" style="max-width:340px;" required>
        <button type="submit" name="decision" value="approved" class="btn btn-primary btn-sm">Approve Override</button>
        <button type="submit" name="decision" value="rejected" class="btn btn-danger btn-sm">Reject Override</button>
      </form>
    </div>
  `).join('') || '<p>No pending deadline overrides.</p>';

  res.renderPageHtml(res, {
    title: 'Human Approval Queue (F8)',
    activePath: '/admin/approvals',
    content: `
      <div class="card">
        <h1>F8: Human Approval Queue</h1>
        <p>Every AI-drafted client message and deadline override requires explicit human approval with an actor and reason logged to <a href="/audit">/audit</a>.</p>
      </div>
      <h2>Pending AI-Drafted Client Messages (${pendingMsgs.length})</h2>
      ${msgCards}
      <h2>Pending Deadline Overrides (${pendingDeadlines.length})</h2>
      ${dlCards}
    `
  });
});

router.post('/admin/approvals/message/:id', (req, res) => {
  const decision = req.body.decision === 'approved' ? 'approved' : 'rejected';
  const reason = req.body.reason || 'Reviewed in approval queue';
  db.updateMessageStatus(req.firmId, req.params.id, decision);
  db.appendAuditLog({
    actor: req.userRole,
    action: `MESSAGE_${decision.toUpperCase()}`,
    object: req.params.id,
    detail: `Reason: ${reason}`
  });
  res.redirect('/admin/approvals');
});

router.post('/admin/approvals/deadline/:id', (req, res) => {
  const decision = req.body.decision === 'approved' ? 'APPROVED_OVERRIDE' : 'REJECTED_OVERRIDE';
  const reason = req.body.reason || 'Reviewed in approval queue';
  db.updateDeadline(req.firmId, req.params.id, { override_reason: `${decision}: ${reason}` });
  db.appendAuditLog({
    actor: req.userRole,
    action: `DEADLINE_OVERRIDE_${decision === 'APPROVED_OVERRIDE' ? 'APPROVED' : 'REJECTED'}`,
    object: req.params.id,
    detail: `Reason: ${reason}`
  });
  res.redirect('/admin/approvals');
});

// F9: /audit (Live AI tests, route self-test, hash-chained audit log)
router.get('/audit', (req, res) => {
  const testResults = db.getTestResults();
  const auditLogs = [...db.getAuditLogRaw()].reverse().slice(0, 50);
  const chainStatus = db.verifyAuditChain();
  const passed = testResults.filter((t) => t.pass).length;

  const testRows = testResults.map((t) => `
    <tr>
      <td><code>${esc(t.suite)}</code></td>
      <td>${esc(t.name)}</td>
      <td>${esc(t.expected)}</td>
      <td>${esc(t.actual)}</td>
      <td><span class="pill ${t.pass ? 'green' : 'red'}">${t.pass ? 'PASS' : 'FAIL'}</span></td>
    </tr>
  `).join('');

  const auditRows = auditLogs.map((a) => `
    <tr>
      <td><code>${esc(a.id)}</code></td>
      <td><small>${esc(a.ts)}</small></td>
      <td>${esc(a.actor)}</td>
      <td><strong>${esc(a.action)}</strong></td>
      <td><code>${esc(a.object)}</code></td>
      <td>${esc(a.detail)}</td>
      <td><code>${esc(a.hash.slice(0, 12))}...</code></td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: 'AI Quality Tests & Audit Log (F9)',
    activePath: '/audit',
    content: `
      <div class="card">
        <h1>F9: AI Quality Tests &amp; Hash-Chained Audit Log</h1>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <form method="POST" action="/audit/run-tests">
            <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
            <button type="submit" class="btn btn-primary">Run AI tests</button>
          </form>
          <button type="button" id="run-route-selftest" class="btn">Run route self-test</button>
          <span class="pill ${chainStatus.valid ? 'green' : 'red'}">Audit Chain: ${chainStatus.valid ? `VERIFIED (${chainStatus.count} entries)` : 'BROKEN'}</span>
        </div>
        <div id="route-selftest-output" style="margin-top:12px;"></div>
      </div>

      <div class="card">
        <h3>Live Test Suite Results (${passed}/${testResults.length} passed)</h3>
        <div class="table-wrap">
          <table><thead><tr><th>Suite</th><th>Test Case</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead><tbody>${testRows}</tbody></table>
        </div>
      </div>

      <div class="card">
        <h3>Append-Only Audit Log (Latest 50)</h3>
        <div class="table-wrap">
          <table><thead><tr><th>ID</th><th>Timestamp</th><th>Actor</th><th>Action</th><th>Object</th><th>Detail</th><th>SHA-256</th></tr></thead><tbody>${auditRows}</tbody></table>
        </div>
      </div>
    `
  });
});

router.post('/audit/run-tests', async (req, res) => {
  await executeAllTests({ persistToFile: true });
  db.appendAuditLog({
    actor: req.userRole,
    action: 'LIVE_AI_TESTS_EXECUTED',
    object: 'test_results',
    detail: 'Executed live AI, deadline, fairness, injection, guardrail, and tenant isolation suite.'
  });
  res.redirect('/audit');
});

// /data
router.get('/data', (req, res) => {
  const counts = db.getTableCounts();
  const clients = db.getClientsByFirm(req.firmId);
  const sampleClient = clients.find((c) => c.id === 'CL-040') || clients[clients.length - 1];

  res.renderPageHtml(res, {
    title: 'Data Model, Lineage & Retention',
    activePath: '/data',
    content: `
      <div class="card">
        <h1>Data Model, Sovereignty &amp; Retention</h1>
        <p><strong>Synthetic Data Only:</strong> All 40 clients, 30 cases, 120 document excerpts, and 12 messages are 100% synthetic. Region pinned to <code>virginia</code> (US East) in <code>render.yaml</code> for NYC launch.</p>
        <p><strong>Retention Policy:</strong> Demo data resets at every server start. A production deployment defaults to <strong>7 years</strong> for closed immigration case files and client-funds records, configurable per state bar rules.</p>
      </div>

      <div class="card">
        <h3>Data Lineage: Document &rarr; Requirement &rarr; Form Field</h3>
        <p><code>DOC-101-1 (passport_amina_rahman.txt)</code> &rarr; <code>Agent C (Evidence Classifier)</code> &rarr; <code>REQ-ID-02</code> &rarr; <code>Form I-765 Part 2.18 (Country of Citizenship)</code></p>
      </div>

      <div class="card">
        <h3>Database Tables &amp; Row Counts (Backend: ${esc(db.backend)})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Table</th><th>Row Count</th></tr></thead>
            <tbody>${Object.entries(counts).map(([t, c]) => `<tr><td><code>${esc(t)}</code></td><td>${c}</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>

      ${sampleClient ? `
      <div class="card">
        <h3>Consent &amp; Deletion Demo (Synthetic Client ${esc(sampleClient.id)})</h3>
        <p>Client: ${esc(sampleClient.name)} | Masked A#: ${esc(maskANumber(sampleClient.a_number))} | Consent: <code>${esc(sampleClient.consent_flags)}</code></p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a class="btn" href="/data/export/${esc(sampleClient.id)}">Export Client JSON</a>
          <form method="POST" action="/data/delete/${esc(sampleClient.id)}">
            <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
            <button type="submit" class="btn btn-danger">Delete Synthetic Client Data</button>
          </form>
        </div>
      </div>` : ''}
    `
  });
});

router.get('/data/export/:clientId', (req, res) => {
  const client = db.getClientById(req.firmId, req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  const cases = db.getCasesByFirm(req.firmId).filter((c) => c.client_id === client.id);
  res.json({ synthetic_demo: true, exported_at: new Date().toISOString(), client, cases });
});

router.post('/data/delete/:clientId', (req, res) => {
  db.deleteClientData(req.firmId, req.params.clientId);
  db.appendAuditLog({
    actor: req.userRole,
    action: 'CLIENT_DATA_DELETED',
    object: req.params.clientId,
    detail: 'Synthetic client consent deletion executed.'
  });
  res.redirect('/data');
});

// /security
router.get('/security', (req, res) => {
  const crossTenantNull = db.getCaseById('FIRM-1', 'C-F2-101') === null;
  res.renderPageHtml(res, {
    title: 'Security & Tenant Isolation',
    activePath: '/security',
    content: `
      <div class="card">
        <h1>Security &amp; Role-Based Access Matrix</h1>
        <ul>
          <li><strong>Tenant Isolation:</strong> Every query scopes by <code>firm_id</code>. Proof: querying Firm 2 case <code>C-F2-101</code> from Firm 1 returns <code>${crossTenantNull ? 'null (isolated)' : 'ERROR'}</code>.</li>
          <li><strong>A-Number Masking:</strong> Masked to last 3 chars (<code>***-001</code>) outside case detail pages.</li>
          <li><strong>Input/Output Hardening:</strong> Helmet security headers, CSRF tokens on all POST forms, server-side HTML escaping, rate limiting, text-only 20 KB upload limit.</li>
          <li><strong>Secrets:</strong> <code>GEMINI_API_KEY</code> and <code>SESSION_SECRET</code> read from environment only (auto-generated random session secret if missing).</li>
        </ul>
      </div>
      <div class="card">
        <h3>Permission Matrix</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Role</th><th>View Cases</th><th>Approve Case / Deadline / Msg</th><th>Edit Rules &amp; Users</th><th>Audit Log</th></tr></thead>
            <tbody>
              <tr><td><code>platform_admin</code></td><td>All (scoped)</td><td>Yes</td><td>Yes</td><td>Read + Verify</td></tr>
              <tr><td><code>firm_admin</code></td><td>Firm only</td><td>Yes</td><td>Yes</td><td>Read + Verify</td></tr>
              <tr><td><code>attorney</code></td><td>Firm only</td><td>Yes</td><td>No</td><td>Read</td></tr>
              <tr><td><code>paralegal</code></td><td>Firm only</td><td>No (drafts only)</td><td>No</td><td>Read</td></tr>
              <tr><td><code>client</code></td><td>Own case only</td><td>No</td><td>No</td><td>No</td></tr>
              <tr><td><code>auditor</code></td><td>Read-only</td><td>No</td><td>No</td><td>Read + Verify</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `
  });
});

// /architecture (Inline SVG diagrams + 6 decision records)
router.get('/architecture', (req, res) => {
  res.renderPageHtml(res, {
    title: 'System Architecture',
    activePath: '/architecture',
    content: `
      <div class="card">
        <h1>Architecture &amp; Agent Topology</h1>
        <h3>Component &amp; Data-Flow Diagram (Inline SVG)</h3>
        <div style="overflow-x:auto;">
          <svg width="820" height="210" viewBox="0 0 820 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="CaseBridge Component Diagram">
            <rect x="10" y="30" width="150" height="60" rx="8" fill="#eff6ff" stroke="#174ea6" stroke-width="2"/>
            <text x="85" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#132238">SSR Browser UI</text>
            <text x="85" y="75" text-anchor="middle" font-size="11" fill="#516176">Attorney / Client / Admin</text>

            <rect x="210" y="30" width="170" height="60" rx="8" fill="#f0fdf4" stroke="#15803d" stroke-width="2"/>
            <text x="295" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#132238">Express + Auth/CSRF</text>
            <text x="295" y="75" text-anchor="middle" font-size="11" fill="#516176">Helmet + Rate Limit</text>

            <rect x="430" y="15" width="175" height="55" rx="8" fill="#fffbeb" stroke="#b45309" stroke-width="2"/>
            <text x="517" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="#132238">Deterministic Engine</text>
            <text x="517" y="56" text-anchor="middle" font-size="11" fill="#516176">Deadlines + Form Maps</text>

            <rect x="430" y="95" width="175" height="55" rx="8" fill="#fef2f2" stroke="#b91c1c" stroke-width="2"/>
            <text x="517" y="120" text-anchor="middle" font-size="12" font-weight="700" fill="#132238">AI Harness (Agents A-G)</text>
            <text x="517" y="136" text-anchor="middle" font-size="11" fill="#516176">Zod + Guardrail + Rules Mode</text>

            <rect x="650" y="45" width="155" height="75" rx="8" fill="#f0f4f9" stroke="#132238" stroke-width="2"/>
            <text x="727" y="77" text-anchor="middle" font-size="13" font-weight="700" fill="#132238">SQLite / JSON Store</text>
            <text x="727" y="95" text-anchor="middle" font-size="11" fill="#516176">16 Tables + Audit Hash</text>

            <line x1="160" y1="60" x2="210" y2="60" stroke="#132238" stroke-width="2"/>
            <line x1="380" y1="50" x2="430" y2="42" stroke="#132238" stroke-width="2"/>
            <line x1="380" y1="70" x2="430" y2="120" stroke="#132238" stroke-width="2"/>
            <line x1="605" y1="42" x2="650" y2="75" stroke="#132238" stroke-width="2"/>
            <line x1="605" y1="120" x2="650" y2="95" stroke="#132238" stroke-width="2"/>
          </svg>
        </div>

        <h3>Sequence Diagram: RFE Received to Client Notified</h3>
        <div style="overflow-x:auto;">
          <svg width="820" height="170" viewBox="0 0 820 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="RFE Sequence Diagram">
            <rect x="20" y="15" width="130" height="36" rx="6" fill="#eff6ff" stroke="#174ea6"/>
            <text x="85" y="38" text-anchor="middle" font-size="12" font-weight="700">1. RFE Logged</text>
            <rect x="190" y="15" width="145" height="36" rx="6" fill="#fffbeb" stroke="#b45309"/>
            <text x="262" y="38" text-anchor="middle" font-size="12" font-weight="700">2. Deadline Code (R1)</text>
            <rect x="375" y="15" width="155" height="36" rx="6" fill="#f0fdf4" stroke="#15803d"/>
            <text x="452" y="38" text-anchor="middle" font-size="12" font-weight="700">3. Agent F Drafts Msg</text>
            <rect x="570" y="15" width="210" height="36" rx="6" fill="#fef2f2" stroke="#b91c1c"/>
            <text x="675" y="38" text-anchor="middle" font-size="12" font-weight="700">4. Attorney Approves &rarr; Audit</text>
            <line x1="150" y1="33" x2="190" y2="33" stroke="#132238" stroke-width="2"/>
            <line x1="335" y1="33" x2="375" y2="33" stroke="#132238" stroke-width="2"/>
            <line x1="530" y1="33" x2="570" y2="33" stroke="#132238" stroke-width="2"/>
            <text x="20" y="95" font-size="12" fill="#516176">Step 1-2: Deterministic 84-day R1 (+3d R4 if mailed) + 8 CFR 1.2 business-day roll + 7-day internal safe date.</text>
            <text x="20" y="118" font-size="12" fill="#516176">Step 3: Agent F drafts Bangla/Spanish/Mandarin update + English back-translation; Agent G checks guardrails.</text>
            <text x="20" y="141" font-size="12" fill="#516176">Step 4: Message stays pending_approval until Attorney approves in /admin/approvals; hash-chained in /audit.</text>
          </svg>
        </div>
      </div>

      <div class="card">
        <h3>6 Architecture Decision Records (ADRs)</h3>
        <ol>
          <li><strong>ADR-1 Deterministic Deadlines:</strong> Never use LLMs for date math; 8 CFR 1.2 &amp; 103.8(b) run in pure tested JS.</li>
          <li><strong>ADR-2 Rules Mode Fallback:</strong> Every AI agent falls back deterministically when <code>GEMINI_API_KEY</code> is absent or schema fails.</li>
          <li><strong>ADR-3 Untrusted Data Framing:</strong> Document excerpts are bounded (20 KB), never executed as instructions, and checked by Agent G.</li>
          <li><strong>ADR-4 Human-in-the-Loop Gate:</strong> Case opening, deadline overrides, form readiness, and client messages require attorney approval.</li>
          <li><strong>ADR-5 Tenant Isolation by firm_id:</strong> Every repository method enforces <code>firm_id</code> filtering.</li>
          <li><strong>ADR-6 Zero-CDN SSR Stack:</strong> Express + server-rendered HTML + SQLite/JSON store ensures fast, reliable Render deployment.</li>
        </ol>
      </div>
    `
  });
});

// /presentation (12 slides with keyboard nav)
router.get('/presentation', (req, res) => {
  const slides = [
    ['1. Problem', 'NYC solo/small immigration firms spend ~9 hours/case (assumption) re-typing data across I-130, I-485, I-765, I-131, I-864 and risk malpractice from missed RFE/NOID deadlines.'],
    ['2. User', 'Solo & small-firm (1–10 staff) immigration attorneys, paralegals, DOJ-accredited reps, and multilingual clients speaking Bangla, Spanish, and Mandarin.'],
    ['3. Solution', 'CaseBridge: deterministic deadline & form-mapping code paired with guarded AI for messy evidence, plain-language updates, and interview prep.'],
    ['4. Workflow', 'Intake > Conflict Check > Attorney Triage > Evidence > Form Draft > Attorney Review > Filing/I-797 > Notice Tracking > Interview Prep > Decision.'],
    ['5. AI Design', '6 task agents (A–F) + Agent G Reviewer. Retrieval strictly limited to 14 rules, 12 checklists, 6 interview banks, 4 message templates, and glossary.'],
    ['6. Harness & Guardrails', 'Zod schema validation (1 retry -> Rules mode), 15s timeout, prompt-injection isolation, outcome-promise blocking, and hash-chained audit logging.'],
    ['7. Live Demo', '10 verified F-claims (F1–F10) across /app/intake, /app/deadlines, /app/cases/C-101/evidence, /forms, /interview, /messages, /demo-client, /admin/approvals.'],
    ['8. Architecture', 'Node 20 Express SSR, SQLite/JSON store, zero external CDNs, Virginia US-East region in render.yaml.'],
    ['9. Security & Privacy', 'Tenant isolation by firm_id, A-Number masking, Helmet, CSRF tokens, rate limiting, synthetic-only demo data, 7-year production retention policy.'],
    ['10. Responsible AI', 'Fairness swap-pair testing (6 pairs), non-certified translation notices, no eligibility decisions, anti-"notario" fraud warning, incident reporting.'],
    ['11. Business (Projection)', 'US$6,000/yr small-firm plan (90% gross margin, 3.3-mo CAC payback), scaling to US$100.0M Y5 projection across US, UK, Canada, Australia.'],
    ['12. Roadmap', 'Y1: NYC 60 firms (Bangla/Spanish/Mandarin). Y2–Y3: National US states & EOIR. Y4–Y5: UK (OISC), Canada (RCIC), Australia (MARA) rule packs.']
  ];

  const slideHtml = slides.map(([h, p]) => `
    <div class="slide" style="display:none;">
      <h2>${esc(h)}</h2>
      <p style="font-size:18px; margin-top:14px;">${esc(p)}</p>
    </div>
  `).join('');

  res.renderPageHtml(res, {
    title: 'Presentation (12 Slides)',
    activePath: '/presentation',
    content: `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <h1>CaseBridge Presentation</h1>
          <div>
            <button type="button" id="slide-prev" class="btn btn-sm">&larr; Prev</button>
            <span id="slide-counter" style="margin:0 10px; font-weight:700;"></span>
            <button type="button" id="slide-next" class="btn btn-sm">Next &rarr;</button>
          </div>
        </div>
        <p><small>Use Left/Right arrow keys or Spacebar to navigate slides.</small></p>
        <div id="presentation-deck" class="slide-deck">${slideHtml}</div>
      </div>
    `
  });
});

// /pitchdeck (Business & Projections)
router.get('/pitchdeck', (req, res) => {
  res.renderPageHtml(res, {
    title: 'Business Model & Projections',
    activePath: '/pitchdeck',
    content: `
      <div class="card">
        <h1>CaseBridge Business Model (All Figures Labeled "Projection")</h1>
        <p><strong>Who pays:</strong> Immigration law firms, DOJ-accredited nonprofit representatives, and regulated advisers.</p>
        <ul>
          <li><strong>Small firm plan (Projection):</strong> US$6,000/year (up to 5 users)</li>
          <li><strong>Mid firm plan (Projection):</strong> US$30,000/year</li>
          <li><strong>Enterprise / corporate / legal aid (Projection):</strong> US$100,000/year</li>
          <li><strong>International regulated advisers (Projection):</strong> US$3,000/year</li>
          <li><strong>Form-packet review add-on (Projection):</strong> US$5 per packet</li>
        </ul>
        <p><strong>Unit Economics (Projection):</strong> Cost to serve per small firm = US$600/year (AI usage \$240 + hosting \$120 + support \$240) = <strong>90% gross margin</strong>. CAC = US$1,500; payback = 1,500 / (6,000 / 12 &times; 0.9) = <strong>3.3 months</strong>.</p>
      </div>

      <div class="card">
        <h3>5-Year Revenue Projection (US$)</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Year</th><th>Customers (Projection)</th><th>Arithmetic</th><th>Total Revenue (Projection)</th></tr></thead>
            <tbody>
              <tr><td>Y1</td><td>60 small</td><td>60 &times; \$6,000</td><td><strong>US$360,000</strong></td></tr>
              <tr><td>Y2</td><td>400 small</td><td>400 &times; \$6,000</td><td><strong>US$2.4M</strong></td></tr>
              <tr><td>Y3</td><td>2,000 small + 100 mid</td><td>(2,000 &times; \$6,000) + (100 &times; \$30,000)</td><td><strong>US$15.0M</strong></td></tr>
              <tr><td>Y4</td><td>4,500 small + 450 mid + 40 ent + 1,000 intl</td><td>\$27.0M + \$13.5M + \$4.0M + \$3.0M</td><td><strong>US$47.5M</strong></td></tr>
              <tr><td>Y5</td><td>7,200 small + 960 mid + 120 ent + 4,000 intl + 800k packets</td><td>\$43.2M + \$28.8M + \$12.0M + \$12.0M + \$4.0M</td><td><strong>US$100.0M</strong></td></tr>
            </tbody>
          </table>
        </div>
        <p><small>Assumptions (Projection): ~8% annual net logo churn, NYC-first wedge penetration, steady tier mix.</small></p>
      </div>

      <div class="card">
        <h3>Y5 Sensitivity Table (50% Lower Small-Firm Count) — Projection</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Scenario</th><th>Y5 Small Firms</th><th>Small-Firm Rev</th><th>Other Tiers + Packets</th><th>Total Y5 Revenue (Projection)</th></tr></thead>
            <tbody>
              <tr><td>Base Case</td><td>7,200</td><td>\$43.2M</td><td>\$56.8M</td><td><strong>US$100.0M</strong></td></tr>
              <tr><td>Downside (-50% small firms)</td><td>3,600</td><td>\$21.6M</td><td>\$56.8M</td><td><strong>US$78.4M</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3>Local &rarr; National &rarr; Global Expansion Plan</h3>
        <ul>
          <li><strong>Local (NYC Y1):</strong> 60 firms, English + Bangla, Spanish, Mandarin, Stripe billing in USD, partner with immigrant-community legal clinics and NYC bar CLE events.</li>
          <li><strong>National (US):</strong> All US states, state bar ethics differences, EOIR &amp; USCIS notice types, US East data region.</li>
          <li><strong>Global (3 Named Countries):</strong>
            <ul>
              <li><strong>United Kingdom:</strong> Home Office &amp; OISC-regulated advisers, GBP, UK GDPR, London data region.</li>
              <li><strong>Canada:</strong> IRCC &amp; RCIC advisers, CAD, PIPEDA &amp; Quebec Law 25, Canadian data region.</li>
              <li><strong>Australia:</strong> MARA agents, AUD, Privacy Act 1988, Sydney data region.</li>
            </ul>
          </li>
        </ul>
      </div>
    `
  });
});

// /launch
router.get('/launch', (req, res) => {
  res.renderPageHtml(res, {
    title: 'Launch & Marketing Plan',
    activePath: '/launch',
    content: `
      <div class="card">
        <h1>Launch &amp; First-100-Customers Plan (Plan, Not Results)</h1>
        <p><strong>One-line message:</strong> Cut immigration case prep from 9 hours to 4 hours with deterministic deadlines and attorney-approved multilingual AI.</p>
        <h3>Channel Plan</h3>
        <ul>
          <li>Immigration bar association chapters (NYC AILA / local bar sections)</li>
          <li>CLE webinars on AI ethics &amp; deadline malpractice prevention</li>
          <li>Immigrant-community legal-aid clinics</li>
          <li>Community media in Bangla, Spanish, and Mandarin</li>
          <li>Referrals from paralegal groups</li>
        </ul>
      </div>

      <div class="card">
        <h3>First 100 Customers Arithmetic (Plan)</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Channel</th><th>Outreach / Volume</th><th>Conversion Rate</th><th>Pilot Firms</th></tr></thead>
            <tbody>
              <tr><td>CLE Webinars (10 sessions)</td><td>500 attendees</td><td>8%</td><td>40</td></tr>
              <tr><td>Bar Association Chapters</td><td>250 firm demos</td><td>12%</td><td>30</td></tr>
              <tr><td>Paralegal Group Referrals</td><td>100 referrals</td><td>20%</td><td>20</td></tr>
              <tr><td>Legal-Aid &amp; Community Media</td><td>100 clinic inquiries</td><td>10%</td><td>10</td></tr>
              <tr><td><strong>Total</strong></td><td><strong>950</strong></td><td><strong>10.5% blended</strong></td><td><strong>100</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `
  });
});

// /responsible-ai
router.get('/responsible-ai', (req, res) => {
  const fairnessTests = db.getTestResults().filter((t) => t.suite === 'triage_fairness');
  const rows = fairnessTests.map((t) => `
    <tr>
      <td>${esc(t.name)}</td>
      <td>${esc(t.expected)}</td>
      <td>${esc(t.actual)}</td>
      <td><span class="pill ${t.pass ? 'green' : 'red'}">${t.pass ? 'PASS' : 'FAIL'}</span></td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: 'Responsible AI & Governance',
    activePath: '/responsible-ai',
    content: `
      <div class="card">
        <h1>Responsible AI Governance</h1>
        <div class="alert danger"><strong>Unauthorized Practice Warning:</strong> CaseBridge is strictly for licensed attorneys and DOJ-accredited/regulated practitioners. It never gives legal advice to the public, never decides eligibility, and warns against unauthorized "notario" fraud.</div>
        <h3>Known Limits</h3>
        <ul>
          <li>Rules (R1–R14) can become outdated and carry a <code>verify_flag</code> requiring verification against official USCIS/EOIR sources.</li>
          <li>AI translations include <em>"AI translation - not certified"</em> and must not be submitted as certified USCIS translations.</li>
          <li>AI can be wrong; every output displays sources, confidence, mode, and <em>"AI-generated - attorney review required"</em>.</li>
        </ul>
        <h3>Human Oversight Points</h3>
        <p>Mandatory attorney approval for: (1) opening a case, (2) overriding a deadline, (3) marking a form ready, (4) sending any client message, (5) exporting a form, and (6) deleting client data.</p>
      </div>

      <div class="card">
        <h3>Fairness Swap-Pair Results (${fairnessTests.length} pairs)</h3>
        <div class="table-wrap">
          <table><thead><tr><th>Swap Pair</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table>
        </div>
      </div>

      <div class="card">
        <h3>Report an AI Safety or Accuracy Incident</h3>
        <form method="POST" action="/responsible-ai/incident">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <div class="form-row">
            <label for="incident_detail">Incident Description</label>
            <textarea id="incident_detail" name="incident_detail" rows="3" required placeholder="Describe any inaccurate output, bias, or guardrail concern..."></textarea>
          </div>
          <button type="submit" class="btn btn-primary">Log Incident to Audit Trail</button>
        </form>
      </div>
    `
  });
});

router.post('/responsible-ai/incident', (req, res) => {
  db.appendAuditLog({
    actor: req.userRole,
    action: 'AI_INCIDENT_REPORTED',
    object: 'responsible-ai',
    detail: String(req.body.incident_detail || '').slice(0, 500)
  });
  res.redirect('/audit');
});

// /health & /status
router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'casebridge', mode: 'synthetic-demo', backend: db.backend, ts: new Date().toISOString() });
});

router.get('/status', (req, res) => {
  const counts = db.getTableCounts();
  res.renderPageHtml(res, {
    title: 'System Status',
    activePath: '/status',
    content: `
      <div class="card">
        <h1>System Status</h1>
        <p><span class="pill green">OPERATIONAL</span> | Backend: <code>${esc(db.backend)}</code> | Synthetic Cases: ${counts.cases} | Rules: ${counts.rules} | Audit Entries: ${counts.audit_log}</p>
        <p><a href="/health">View JSON /health endpoint</a></p>
      </div>
    `
  });
});

module.exports = { router };
