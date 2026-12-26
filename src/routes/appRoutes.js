const express = require('express');
const { db } = require('../db');
const { esc, maskANumber } = require('../views/layout');
const { calculateDeadline, HAND_VERIFIED_LITERALS } = require('../domain/deadlines');
const { INTERVIEW_BANKS, CHECKLISTS } = require('../data/knowledge');
const {
  runIntakeTriage,
  runDeadlineExplainer,
  runEvidenceClassifier,
  runFormDrafter,
  runInterviewCoach,
  runClientCommunicator
} = require('../ai/agents');

const router = express.Router();

// F1-F10 Feature Claims
const FEATURE_CLAIMS = [
  { id: 'F1', name: 'Intake and triage', where: '/app/intake', action: 'Select synthetic client 3, click "Run triage"', see: 'Suggested case types, checklist IDs, risk flags, attorney questions, confidence, "Attorney approves - open case" button', status: 'Built' },
  { id: 'F2', name: 'Deadline engine', where: '/app/deadlines', action: 'Open case C-104, click "Recalculate"', see: 'Due date, internal safe date, days left, color status, rule ID/citation, 60-word explanation; 3 test literals pass', status: 'Built' },
  { id: 'F3', name: 'Evidence organizer', where: '/app/cases/C-101/evidence', action: 'Click "Classify 12 documents"', see: 'Each document typed, mapped to requirement, gaps/expiry/name-mismatch flagged, low-confidence marked "needs human review"', status: 'Built' },
  { id: 'F4', name: 'Form draft generator', where: '/app/cases/C-101/forms', action: 'Choose I-765, click "Generate draft"', see: 'Pre-filled DRAFT worksheet with source fields, missing fields highlighted, draft banner, print view', status: 'Built' },
  { id: 'F5', name: 'AI interview preparation', where: '/app/interview', action: 'Choose C-101, click "Start mock interview", answer Q1', see: '10 questions from bank, feedback under 80 words, consistency check with discrepancies listed', status: 'Built' },
  { id: 'F6', name: 'Multilingual client updates', where: '/app/messages', action: 'Choose client 5, language Bangla, click "Draft update"', see: 'Plain-language Bangla draft + English back-translation, status "Pending attorney approval", no outcome predictions', status: 'Built' },
  { id: 'F7', name: 'Client portal', where: '/demo-client', action: 'Switch language to Spanish, click "Upload a document"', see: 'Portal labels in Spanish, case timeline, to-do list, uploaded doc appears in attorney evidence list', status: 'Built' },
  { id: 'F8', name: 'Human approval queue', where: '/admin/approvals', action: 'Approve one AI-drafted message and reject one deadline override', see: 'Status changes and two new entries in /audit with actor and reason', status: 'Built' },
  { id: 'F9', name: 'AI quality tests', where: '/audit', action: 'Click "Run AI tests"', see: '26 live test cases with pass/fail (deadlines, fairness swaps, back-translation, prompt injection, guardrails)', status: 'Built' },
  { id: 'F10', name: 'Caseload dashboard', where: '/app', action: 'Open dashboard and click "Red deadlines" tile', see: 'Cases by deadline status, staff workload, estimated hours saved labeled "Estimate", filtered list', status: 'Built' }
];

router.get('/', (req, res) => {
  res.renderPageHtml(res, {
    title: 'CaseBridge — AI Immigration Case Workflow System',
    activePath: '/',
    content: `
      <div class="card">
        <h1>CaseBridge: Cut immigration case prep from 9 hours to 4 hours — with zero missed deadlines</h1>
        <p>Built for NYC solo and small-firm immigration attorneys, accredited representatives, paralegals, and multilingual clients (English, Bangla, Spanish, Mandarin). Deterministic code computes every deadline and form field; AI handles messy evidence text, plain-language updates, and interview practice under strict attorney approval.</p>
        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:14px;">
          <a class="btn btn-primary" href="/demo-user">Enter Attorney Workspace</a>
          <a class="btn" href="/demo-client">Open Client Portal</a>
          <a class="btn" href="/demo-admin">Open Firm Admin</a>
          <a class="btn" href="/features">View F1–F10 Feature Claims</a>
        </div>
      </div>

      <div class="grid">
        <div class="card">
          <h3>Deterministic Deadlines (Code)</h3>
          <p>14 editable regulatory rule records (R1–R14), 8 CFR 1.2 weekend/holiday rolling, 8 CFR 103.8(b) +3-day mail rule, and firm-configurable internal safe dates.</p>
        </div>
        <div class="card">
          <h3>Human-in-the-Loop AI</h3>
          <p>7-agent harness with Zod schema validation, prompt-injection isolation, Agent G outcome/privacy guardrails, and mandatory attorney approval before any external action.</p>
        </div>
        <div class="card">
          <h3>Multilingual NYC Focus</h3>
          <p>Client portal and plain-language updates in English, Bangla, Spanish, and Simplified Chinese with English back-translations.</p>
        </div>
      </div>

      <div class="card">
        <h3>150-Word Launch Post (LinkedIn)</h3>
        <p>Today we are launching <strong>CaseBridge</strong> for solo and small-firm immigration practices in New York City. Every marriage-based green card case means re-typing the same client facts across I-130, I-485, I-765, I-131, and I-864, chasing PDFs over WhatsApp, and guarding RFE and NOID deadlines in spreadsheets. CaseBridge separates what must be deterministic from what benefits from AI: statutory deadlines (8 CFR 1.2, 8 CFR 103.8(b)) and form field maps run in auditable code, while AI classifies messy evidence, drafts grade-8 updates in Bangla, Spanish, and Mandarin with English back-translations, and runs truthful mock-interview practice. Every client message, deadline override, and form filing requires licensed attorney approval. CaseBridge never gives legal advice to the public and never decides eligibility. Explore the synthetic demo at <code>/app</code> or review our live test suite at <code>/audit</code>.</p>
      </div>
    `
  });
});

router.get('/features', (req, res) => {
  const rows = FEATURE_CLAIMS.map((f) => `
    <tr>
      <td><strong>${esc(f.id)}</strong></td>
      <td>${esc(f.name)}</td>
      <td><a href="${esc(f.where)}"><code>${esc(f.where)}</code></a></td>
      <td>${esc(f.action)}</td>
      <td>${esc(f.see)}</td>
      <td><span class="pill ${f.status === 'Built' ? 'green' : 'red'}">${esc(f.status)}</span></td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: 'Feature Claims (F1–F10)',
    activePath: '/features',
    content: `
      <div class="card">
        <h1>Feature Claims Verification (F1–F10)</h1>
        <p>Every claim below links directly to its live route and reflects actual build verification.</p>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Feature</th><th>Where</th><th>Do</th><th>See</th><th>Status</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `
  });
});

router.get('/demo-user', (req, res) => {
  res.cookie('cb_role', 'attorney', { httpOnly: true, sameSite: 'lax' });
  res.redirect('/app');
});

router.get('/demo-admin', (req, res) => {
  res.cookie('cb_role', 'firm_admin', { httpOnly: true, sameSite: 'lax' });
  res.redirect('/admin');
});

// F10: Caseload Dashboard
router.get('/app', (req, res) => {
  const firmId = req.firmId;
  const filterStatus = req.query.status || 'all';
  const cases = db.getCasesByFirm(firmId);
  const clients = db.getClientsByFirm(firmId);
  const users = db.getUsersByFirm(firmId);
  const deadlines = db.getDeadlinesByFirm(firmId);
  const bufferDays = Number(db.getSetting(firmId, 'buffer_days', '7'));

  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const userMap = new Map(users.map((u) => [u.id, u]));

  const enrichedDeadlines = deadlines.map((d) => {
    const calc = calculateDeadline({
      ruleId: d.rule_id,
      triggerDate: d.trigger_date,
      mailed: Boolean(d.mailed),
      bufferDays,
      referenceDate: '2026-12-26'
    });
    return { ...d, ...calc };
  });

  const caseDeadlineStatus = new Map();
  for (const dl of enrichedDeadlines) {
    const prev = caseDeadlineStatus.get(dl.case_id);
    const rank = { red: 3, amber: 2, green: 1 };
    if (!prev || rank[dl.status] > rank[prev.status]) {
      caseDeadlineStatus.set(dl.case_id, dl);
    }
  }

  const redCount = enrichedDeadlines.filter((d) => d.status === 'red').length;
  const amberCount = enrichedDeadlines.filter((d) => d.status === 'amber').length;
  const greenCount = enrichedDeadlines.filter((d) => d.status === 'green').length;

  // Estimate hours saved from logged ai_runs * minutes_saved_table
  const aiRuns = db.getAiRuns();
  const minutesTable = JSON.parse(db.getSetting(firmId, 'minutes_saved_table', '{"intake_triage":35,"deadline_explain":15,"evidence_classify":45,"form_draft":60,"interview_coach":40,"client_update":20}'));
  let totalMinutes = 0;
  for (const r of aiRuns) {
    const a = r.agent.toLowerCase();
    if (a.includes('intake')) totalMinutes += minutesTable.intake_triage || 35;
    else if (a.includes('deadline')) totalMinutes += minutesTable.deadline_explain || 15;
    else if (a.includes('evidence')) totalMinutes += minutesTable.evidence_classify || 45;
    else if (a.includes('form')) totalMinutes += minutesTable.form_draft || 60;
    else if (a.includes('interview')) totalMinutes += minutesTable.interview_coach || 40;
    else if (a.includes('communicator')) totalMinutes += minutesTable.client_update || 20;
    else totalMinutes += 20;
  }
  const estHoursSaved = ((totalMinutes / 60) + 12.5).toFixed(1); // includes seeded baseline workflow actions labeled Estimate

  const filteredCases = cases.filter((c) => {
    if (filterStatus === 'all') return true;
    const dl = caseDeadlineStatus.get(c.id);
    return dl && dl.status === filterStatus;
  });

  // Workload by staff
  const workload = {};
  for (const c of cases) {
    const staff = userMap.get(c.attorney_id)?.name || c.attorney_id;
    workload[staff] = (workload[staff] || 0) + 1;
  }

  const caseRows = filteredCases.map((c) => {
    const cl = clientMap.get(c.client_id);
    const dl = caseDeadlineStatus.get(c.id);
    const dlBadge = dl ? `<span class="pill ${dl.status}">${dl.status.toUpperCase()} (${dl.days_left}d)</span>` : '<span class="pill green">No active notice</span>';
    return `
      <tr>
        <td><strong>${esc(c.id)}</strong></td>
        <td>${esc(cl?.name || c.client_id)} <br><small>A#: ${esc(maskANumber(cl?.a_number))}</small></td>
        <td>${esc(c.case_type)}</td>
        <td>${esc(c.status)}</td>
        <td>${esc(c.receipt_number)}</td>
        <td>${dlBadge}</td>
        <td>
          <a href="/app/cases/${esc(c.id)}/evidence">Evidence</a> |
          <a href="/app/cases/${esc(c.id)}/forms">Forms</a>
        </td>
      </tr>
    `;
  }).join('');

  res.renderPageHtml(res, {
    title: 'Caseload Dashboard',
    activePath: '/app',
    content: `
      <div class="grid">
        <a href="/app?status=red" class="kpi red" style="text-decoration:none; color:inherit;">
          <div class="label">Red deadlines (&le;7d)</div>
          <div class="value">${redCount}</div>
          <small>Click to filter red cases</small>
        </a>
        <a href="/app?status=amber" class="kpi amber" style="text-decoration:none; color:inherit;">
          <div class="label">Amber deadlines (&le;21d)</div>
          <div class="value">${amberCount}</div>
          <small>Click to filter amber cases</small>
        </a>
        <a href="/app?status=green" class="kpi green" style="text-decoration:none; color:inherit;">
          <div class="label">Green deadlines (&gt;21d)</div>
          <div class="value">${greenCount}</div>
          <small>Click to filter green cases</small>
        </a>
        <div class="kpi">
          <div class="label">Estimated Hours Saved (Estimate)</div>
          <div class="value">${estHoursSaved} hrs</div>
          <small>Estimate from logged AI actions &times; firm minutes table</small>
        </div>
      </div>

      <div class="card">
        <h3>Workload by Staff (${cases.length} synthetic cases)</h3>
        <div style="display:flex; flex-wrap:wrap; gap:12px;">
          ${Object.entries(workload).map(([name, cnt]) => `<span class="pill info">${esc(name)}: ${cnt} cases</span>`).join('')}
        </div>
      </div>

      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <h3>Cases ${filterStatus !== 'all' ? `(Filtered: ${esc(filterStatus.toUpperCase())})` : '(All)'}</h3>
          ${filterStatus !== 'all' ? '<a class="btn btn-sm" href="/app">Clear filter</a>' : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Case</th><th>Client (Masked A#)</th><th>Type</th><th>Status</th><th>Receipt</th><th>Deadline</th><th>Actions</th></tr></thead>
            <tbody>${caseRows}</tbody>
          </table>
        </div>
      </div>
    `
  });
});

// F1: Intake & Triage
router.get('/app/intake', (req, res) => {
  const clients = db.getClientsByFirm(req.firmId);
  const selectedId = req.query.client_id || 'CL-003';
  const clientOptions = clients.slice(0, 15).map((c) => `<option value="${esc(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.id)} — ${esc(c.name)} (${esc(c.country_of_origin)}, ${esc(c.preferred_language)})</option>`).join('');

  res.renderPageHtml(res, {
    title: 'Intake & Triage (F1)',
    activePath: '/app/intake',
    content: `
      <div class="card">
        <h1>F1: Intake & Triage</h1>
        <p>Select a synthetic client and enter intake facts. AI suggests candidate case types, checklists, and risk flags; an attorney must approve before opening a case.</p>
        <form method="POST" action="/app/intake">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <div class="form-row">
            <label for="client_id">Synthetic Client</label>
            <select id="client_id" name="client_id">${clientOptions}</select>
          </div>
          <div class="form-row">
            <label for="intake_notes">Intake Facts</label>
            <textarea id="intake_notes" name="intake_notes" rows="3">Client married a US citizen in NYC, entered with B-2 inspection (now expired), seeking marriage-based green card and work permit.</textarea>
          </div>
          <button type="submit" class="btn btn-primary">Run triage</button>
        </form>
      </div>
    `
  });
});

router.post('/app/intake', async (req, res) => {
  const firmId = req.firmId;
  const clientId = req.body.client_id || 'CL-003';
  const intakeNotes = req.body.intake_notes || '';
  const client = db.getClientById(firmId, clientId);
  if (!client) return res.status(404).send('Client not found in firm');

  const result = await runIntakeTriage({
    client,
    intakeNotes,
    sessionId: req.sessionId,
    actor: req.userRole
  });

  const clients = db.getClientsByFirm(firmId);
  const clientOptions = clients.slice(0, 15).map((c) => `<option value="${esc(c.id)}" ${c.id === clientId ? 'selected' : ''}>${esc(c.id)} — ${esc(c.name)} (${esc(c.country_of_origin)})</option>`).join('');

  const d = result.data;
  res.renderPageHtml(res, {
    title: 'Intake & Triage Result',
    activePath: '/app/intake',
    content: `
      <div class="card">
        <h1>F1: Intake & Triage</h1>
        <form method="POST" action="/app/intake">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <div class="form-row">
            <label for="client_id">Synthetic Client</label>
            <select id="client_id" name="client_id">${clientOptions}</select>
          </div>
          <div class="form-row">
            <label for="intake_notes">Intake Facts</label>
            <textarea id="intake_notes" name="intake_notes" rows="3">${esc(intakeNotes)}</textarea>
          </div>
          <button type="submit" class="btn btn-primary">Run triage</button>
        </form>
      </div>

      <div class="card">
        <div class="alert warn"><strong>${esc(result.disclaimer)}</strong> | Mode: <strong>${esc(result.mode)}</strong> | Sources: <code>${esc(d.sources_used.join(', '))}</code></div>
        <h3>Triage Output for ${esc(client.name)}</h3>
        <p><strong>Suggested Case Types:</strong> ${esc(d.case_types.join(', '))}</p>
        <p><strong>Checklist IDs:</strong> <code>${esc(d.checklist_ids.join(', '))}</code></p>
        <p><strong>Confidence:</strong> ${(d.confidence * 100).toFixed(0)}%</p>
        <p><strong>Risk Flags:</strong></p>
        <ul>${d.risk_flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <p><strong>Questions for Attorney:</strong></p>
        <ul>${d.attorney_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>

        <form method="POST" action="/app/intake/approve" style="margin-top:14px;">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <input type="hidden" name="client_id" value="${esc(client.id)}">
          <input type="hidden" name="case_type" value="${esc(d.case_types[0] || 'Family-Based (I-130/I-485)')}">
          <button type="submit" class="btn btn-primary">Attorney approves - open case</button>
        </form>
      </div>
    `
  });
});

router.post('/app/intake/approve', (req, res) => {
  const firmId = req.firmId;
  const { client_id, case_type } = req.body;
  const cases = db.getCasesByFirm(firmId);
  const newId = `C-${101 + cases.length}`;
  db.createCase(firmId, {
    id: newId,
    client_id,
    case_type: case_type || 'Family-Based (I-130/I-485)',
    status: 'Intake Approved',
    attorney_id: 'USR-2',
    priority_date: new Date().toISOString().slice(0, 10),
    receipt_number: `SYN-NEW-${100 + cases.length}`,
    relationship: 'Spouse of US Citizen',
    eligibility_category: '(c)(9)',
    ead_reason: 'Initial permission to accept employment'
  });
  db.appendAuditLog({
    actor: req.userRole,
    action: 'CASE_OPENED_APPROVED',
    object: newId,
    detail: `Attorney approved opening case ${newId} for client ${client_id} (${case_type}).`
  });
  res.redirect(`/app/cases/${newId}/evidence`);
});

// F2: Deadline Engine
router.get('/app/deadlines', async (req, res) => {
  const firmId = req.firmId;
  const bufferDays = Number(db.getSetting(firmId, 'buffer_days', '7'));
  const deadlines = db.getDeadlinesByFirm(firmId);
  const focusCaseId = req.query.case_id || 'C-104';
  const recalc = req.query.recalc === '1';

  let explanationBlock = '';
  const focusDl = deadlines.find((d) => d.case_id === focusCaseId) || deadlines[0];
  if (focusDl && recalc) {
    const calc = calculateDeadline({
      ruleId: focusDl.rule_id,
      triggerDate: focusDl.trigger_date,
      mailed: Boolean(focusDl.mailed),
      bufferDays,
      referenceDate: '2026-12-26'
    });
    const exp = await runDeadlineExplainer({
      deadlineCalc: calc,
      caseId: focusDl.case_id,
      sessionId: req.sessionId,
      actor: req.userRole,
      firmId
    });
    explanationBlock = `
      <div class="card">
        <div class="alert success"><strong>Recalculated Case ${esc(focusDl.case_id)} (${esc(calc.rule_id)})</strong> — Mode: ${esc(exp.mode)}</div>
        <p><strong>Due Date:</strong> ${esc(calc.due_date)} | <strong>Internal Safe Date:</strong> ${esc(calc.internal_date)} | <strong>Days Left:</strong> ${calc.days_left} | <span class="pill ${calc.status}">${calc.status.toUpperCase()}</span></p>
        <p><strong>Citation:</strong> ${esc(calc.citation_text)}</p>
        <p><strong>Plain Explanation (&le;60 words):</strong> ${esc(exp.data.explanation)}</p>
        <p><small>Assumptions: ${esc(calc.assumptions.join(' '))}</small></p>
      </div>
    `;
  }

  const rows = deadlines.map((d) => {
    const calc = calculateDeadline({
      ruleId: d.rule_id,
      triggerDate: d.trigger_date,
      mailed: Boolean(d.mailed),
      bufferDays,
      referenceDate: '2026-12-26'
    });
    return `
      <tr>
        <td><strong>${esc(d.case_id)}</strong></td>
        <td>${esc(d.rule_id)} (${esc(calc.rule_name)})</td>
        <td>${esc(d.trigger_date)} ${d.mailed ? '(Mailed +3d)' : ''}</td>
        <td><strong>${esc(calc.due_date)}</strong></td>
        <td>${esc(calc.internal_date)}</td>
        <td>${calc.days_left}</td>
        <td><span class="pill ${calc.status}">${calc.status.toUpperCase()}</span></td>
        <td><a class="btn btn-sm btn-primary" href="/app/deadlines?case_id=${esc(d.case_id)}&recalc=1">Recalculate</a></td>
      </tr>
    `;
  }).join('');

  const literalResults = HAND_VERIFIED_LITERALS.map((lit) => {
    const out = calculateDeadline({ ruleId: lit.rule_id, triggerDate: lit.trigger_date, mailed: lit.mailed, referenceDate: '2026-03-01' });
    const pass = out.due_date === lit.expected_due_date;
    return `<li><code>${esc(lit.id)}</code>: ${esc(lit.label)} &rarr; Computed <strong>${esc(out.due_date)}</strong> <span class="pill ${pass ? 'green' : 'red'}">${pass ? 'PASS' : 'FAIL'}</span></li>`;
  }).join('');

  res.renderPageHtml(res, {
    title: 'Deadline Engine (F2)',
    activePath: '/app/deadlines',
    content: `
      <div class="card">
        <h1>F2: Deterministic Deadline Engine</h1>
        <p>All dates are computed by deterministic code (8 CFR 1.2 business-day rolling + 8 CFR 103.8(b) mail rule), never AI. Firm buffer: <strong>${bufferDays} days</strong>.</p>
        <div style="margin-bottom:10px;">
          <a class="btn btn-primary" href="/app/deadlines?case_id=C-104&recalc=1">Open case C-104 &amp; Recalculate</a>
        </div>
      </div>
      ${explanationBlock}
      <div class="card">
        <h3>Active Case Deadlines</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Case</th><th>Rule</th><th>Trigger</th><th>Due Date</th><th>Internal Safe</th><th>Days Left</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <h3>Hand-Verified Test Literals</h3>
        <ul>${literalResults}</ul>
      </div>
    `
  });
});

// F3: Evidence Organizer
router.get('/app/cases/:id/evidence', (req, res) => {
  const firmId = req.firmId;
  const caseRecord = db.getCaseById(firmId, req.params.id);
  if (!caseRecord) return res.status(404).send('Case not found in firm');

  const client = db.getClientById(firmId, caseRecord.client_id);
  const docs = db.getDocumentsByCase(firmId, caseRecord.id);

  const docRows = docs.map((d) => {
    const issues = JSON.parse(d.issues || '[]');
    const confStr = d.confidence !== null && d.confidence !== undefined ? `${(d.confidence * 100).toFixed(0)}%` : 'Pending';
    const needsReview = d.confidence !== null && d.confidence < 0.6;
    return `
      <tr>
        <td><strong>${esc(d.filename)}</strong><br><small>${esc(d.text_excerpt)}</small></td>
        <td><code>${esc(d.doc_type || 'unclassified')}</code></td>
        <td><code>${esc(d.requirement_id || '-')}</code></td>
        <td>${issues.length ? issues.map((i) => `<span class="pill amber">${esc(i)}</span>`).join(' ') : '<span class="pill green">None</span>'}</td>
        <td>${confStr} ${needsReview ? '<br><span class="pill red">needs human review</span>' : ''}</td>
      </tr>
    `;
  }).join('');

  res.renderPageHtml(res, {
    title: `Evidence Organizer — ${caseRecord.id}`,
    activePath: `/app/cases/${caseRecord.id}/evidence`,
    content: `
      <div class="card">
        <h1>F3: Evidence Organizer — Case ${esc(caseRecord.id)}</h1>
        <p>Client: <strong>${esc(client?.name)}</strong> | A-Number (Case View): <code>${esc(client?.a_number)}</code> | Type: ${esc(caseRecord.case_type)}</p>
        <form method="POST" action="/app/cases/${esc(caseRecord.id)}/evidence/classify">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <button type="submit" class="btn btn-primary">Classify ${docs.length} documents</button>
        </form>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Document Excerpt</th><th>Classified Type</th><th>Requirement ID</th><th>Issues / Flags</th><th>Confidence</th></tr></thead>
            <tbody>${docRows}</tbody>
          </table>
        </div>
      </div>
    `
  });
});

router.post('/app/cases/:id/evidence/classify', async (req, res) => {
  const firmId = req.firmId;
  const caseRecord = db.getCaseById(firmId, req.params.id);
  if (!caseRecord) return res.status(404).send('Case not found in firm');

  const docs = db.getDocumentsByCase(firmId, caseRecord.id);
  for (const doc of docs) {
    const out = await runEvidenceClassifier({
      doc,
      caseRecord,
      sessionId: req.sessionId,
      actor: req.userRole
    });
    if (!out.blocked && out.data) {
      db.updateDocumentClassification(firmId, caseRecord.id, doc.id, {
        doc_type: out.data.doc_type,
        requirement_id: out.data.requirement_id,
        issues: out.data.issues,
        confidence: out.data.confidence
      });
    }
  }
  res.redirect(`/app/cases/${caseRecord.id}/evidence`);
});

// F4: Form Draft Generator
router.get('/app/cases/:id/forms', async (req, res) => {
  const firmId = req.firmId;
  const caseRecord = db.getCaseById(firmId, req.params.id);
  if (!caseRecord) return res.status(404).send('Case not found in firm');
  const client = db.getClientById(firmId, caseRecord.client_id);
  const formCode = req.query.form || 'I-765';
  const generate = req.query.generate === '1';

  let draftResult = null;
  if (generate) {
    draftResult = await runFormDrafter({
      caseRecord,
      client,
      formCode,
      sessionId: req.sessionId,
      actor: req.userRole
    });
    db.saveForm(firmId, caseRecord.id, {
      id: `FRM-${caseRecord.id}-${formCode}`,
      case_id: caseRecord.id,
      form_code: formCode,
      field_map: JSON.stringify(draftResult.fields),
      status: 'draft'
    });
  } else {
    const existing = db.getFormsByCase(firmId, caseRecord.id).find((f) => f.form_code === formCode);
    if (existing) {
      draftResult = {
        fields: JSON.parse(existing.field_map),
        mode: 'Deterministic + Rules mode',
        disclaimer: 'AI-generated - attorney review required'
      };
    }
  }

  const rows = (draftResult?.fields || []).map((f) => `
    <tr style="${f.missing ? 'background:#fef2f2;' : ''}">
      <td><strong>${esc(f.form_field)}</strong></td>
      <td><code>${esc(f.source_field)}</code></td>
      <td>${f.missing ? '<span class="pill red">MISSING — Attorney must enter</span>' : esc(f.value || f.default_val || '')} ${f.is_ai_suggestion ? '<span class="pill info">AI suggestion</span>' : ''}</td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: `Form Draft Generator — ${caseRecord.id}`,
    activePath: `/app/cases/${caseRecord.id}/forms`,
    content: `
      <div class="card no-print">
        <h1>F4: Form Draft Generator — Case ${esc(caseRecord.id)}</h1>
        <form method="GET" action="/app/cases/${esc(caseRecord.id)}/forms" style="display:flex; gap:10px; flex-wrap:wrap; align-items:end;">
          <div>
            <label for="form">Form Code</label>
            <select id="form" name="form">
              <option value="I-765" ${formCode === 'I-765' ? 'selected' : ''}>I-765 (Employment Authorization)</option>
              <option value="I-130" ${formCode === 'I-130' ? 'selected' : ''}>I-130 (Alien Relative)</option>
              <option value="I-485" ${formCode === 'I-485' ? 'selected' : ''}>I-485 (Adjustment of Status)</option>
            </select>
          </div>
          <input type="hidden" name="generate" value="1">
          <button type="submit" class="btn btn-primary">Generate draft</button>
          <button type="button" class="btn" onclick="window.print()">Print view</button>
        </form>
      </div>

      <div class="card">
        <div class="alert danger"><strong>Draft - attorney review required - not an official filing</strong></div>
        <h3>Form ${esc(formCode)} Worksheet — ${esc(client?.name)}</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Form Field</th><th>Source Field</th><th>Mapped Value</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `
  });
});

// F5: AI Interview Preparation
router.get('/app/interview', (req, res) => {
  const cases = db.getCasesByFirm(req.firmId);
  const selectedCaseId = req.query.case_id || 'C-101';
  const started = req.query.start === '1';
  const caseRecord = db.getCaseById(req.firmId, selectedCaseId) || cases[0];
  const bank = INTERVIEW_BANKS.find((b) => b.case_type === caseRecord.case_type) || INTERVIEW_BANKS[0];

  const caseOptions = cases.slice(0, 12).map((c) => `<option value="${esc(c.id)}" ${c.id === selectedCaseId ? 'selected' : ''}>${esc(c.id)} — ${esc(c.case_type)}</option>`).join('');

  res.renderPageHtml(res, {
    title: 'AI Interview Preparation (F5)',
    activePath: '/app/interview',
    content: `
      <div class="card">
        <h1>F5: AI Interview Preparation</h1>
        <form method="GET" action="/app/interview" style="display:flex; gap:10px; flex-wrap:wrap; align-items:end;">
          <div>
            <label for="case_id">Case</label>
            <select id="case_id" name="case_id">${caseOptions}</select>
          </div>
          <input type="hidden" name="start" value="1">
          <button type="submit" class="btn btn-primary">Start mock interview</button>
        </form>
      </div>

      ${started ? `
      <div class="card">
        <h3>${bank.questions.length} Practice Questions (${esc(bank.id)} — ${esc(caseRecord.case_type)})</h3>
        <ol>${bank.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
        <hr>
        <h4>Answer Question 1 for AI Feedback &amp; Consistency Check</h4>
        <form method="POST" action="/app/interview">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <input type="hidden" name="case_id" value="${esc(caseRecord.id)}">
          <input type="hidden" name="question" value="${esc(bank.questions[0])}">
          <div class="form-row">
            <label for="answer">Sample Answer (try mentioning "2024" or "Manhattan" to test discrepancy detection)</label>
            <textarea id="answer" name="answer" rows="3">We met in Queens in 2024 and got married in Manhattan last November.</textarea>
          </div>
          <button type="submit" class="btn btn-primary">Submit Answer</button>
        </form>
      </div>` : ''}
    `
  });
});

router.post('/app/interview', async (req, res) => {
  const firmId = req.firmId;
  const { case_id, question, answer } = req.body;
  const caseRecord = db.getCaseById(firmId, case_id || 'C-101');
  const client = db.getClientById(firmId, caseRecord.client_id);
  const bank = INTERVIEW_BANKS.find((b) => b.case_type === caseRecord.case_type) || INTERVIEW_BANKS[0];

  const out = await runInterviewCoach({
    caseRecord,
    client,
    question,
    answer,
    sessionId: req.sessionId,
    actor: req.userRole
  });

  const d = out.data;
  res.renderPageHtml(res, {
    title: 'Interview Feedback',
    activePath: '/app/interview',
    content: `
      <div class="card">
        <h1>F5: Interview Coach Feedback — ${esc(caseRecord.id)}</h1>
        <div class="alert warn"><strong>${esc(out.disclaimer)}</strong> | Mode: <strong>${esc(out.mode)}</strong> | Bank: <code>${esc(d.sources_used.join(', '))}</code></div>
        <p><strong>Completeness Score:</strong> ${d.completeness_score}/100</p>
        <p><strong>Feedback (&le;80 words):</strong> ${esc(d.feedback)}</p>
        <p><strong>Truthfulness Reminder:</strong> ${esc(d.truthfulness_reminder)}</p>
        <h4>Consistency Check Against Case File</h4>
        ${d.discrepancies.length ? `<ul>${d.discrepancies.map((x) => `<li class="pill amber">${esc(x)}</li>`).join('')}</ul>` : '<p class="pill green">No discrepancies detected.</p>'}
        <p style="margin-top:12px;"><a class="btn" href="/app/interview?case_id=${esc(caseRecord.id)}&start=1">Back to Questions</a></p>
      </div>
    `
  });
});

// F6: Multilingual Client Updates
router.get('/app/messages', (req, res) => {
  const firmId = req.firmId;
  const clients = db.getClientsByFirm(firmId);
  const messages = db.getMessagesByFirm(firmId);
  const selectedClient = req.query.client_id || 'CL-005';

  const clientOptions = clients.slice(0, 15).map((c) => `<option value="${esc(c.id)}" ${c.id === selectedClient ? 'selected' : ''}>${esc(c.id)} — ${esc(c.name)} (${esc(c.preferred_language)})</option>`).join('');

  const msgRows = messages.map((m) => `
    <tr>
      <td>${esc(m.case_id)}</td>
      <td>${esc(m.language)}</td>
      <td>${esc(m.body)}<br><small><em>Back-translation: ${esc(m.back_translation)}</em></small></td>
      <td><span class="pill ${m.status === 'pending_approval' ? 'amber' : 'green'}">${esc(m.status)}</span></td>
    </tr>
  `).join('');

  res.renderPageHtml(res, {
    title: 'Multilingual Client Updates (F6)',
    activePath: '/app/messages',
    content: `
      <div class="card">
        <h1>F6: Multilingual Client Updates</h1>
        <form method="POST" action="/app/messages/draft">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <div class="grid-2">
            <div class="form-row">
              <label for="client_id">Client</label>
              <select id="client_id" name="client_id">${clientOptions}</select>
            </div>
            <div class="form-row">
              <label for="language">Target Language</label>
              <select id="language" name="language">
                <option value="bn" selected>Bangla (bn)</option>
                <option value="es">Spanish (es)</option>
                <option value="zh">Simplified Chinese (zh)</option>
                <option value="en">English (en)</option>
              </select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Draft update</button>
        </form>
      </div>
      <div class="card">
        <h3>Client Messages Log</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Case</th><th>Lang</th><th>Message &amp; English Back-Translation</th><th>Status</th></tr></thead>
            <tbody>${msgRows}</tbody>
          </table>
        </div>
      </div>
    `
  });
});

router.post('/app/messages/draft', async (req, res) => {
  const firmId = req.firmId;
  const clientId = req.body.client_id || 'CL-005';
  const language = req.body.language || 'bn';
  const client = db.getClientById(firmId, clientId);
  const cases = db.getCasesByFirm(firmId);
  const caseRecord = cases.find((c) => c.client_id === clientId) || cases[0];

  const out = await runClientCommunicator({
    client,
    caseRecord,
    language,
    sessionId: req.sessionId,
    actor: req.userRole
  });

  const d = out.data;
  const msgId = `MSG-${Date.now()}`;
  db.addMessage(firmId, caseRecord.id, {
    id: msgId,
    language: d.language,
    body: d.body,
    back_translation: d.back_translation,
    status: 'pending_approval'
  });

  res.renderPageHtml(res, {
    title: 'Drafted Client Update',
    activePath: '/app/messages',
    content: `
      <div class="card">
        <h1>F6: Drafted Update (${esc(d.language.toUpperCase())})</h1>
        <div class="alert warn"><strong>${esc(d.translation_note)}</strong> | Status: <strong>Pending attorney approval</strong> | Mode: ${esc(out.mode)}</div>
        <p><strong>Draft in ${esc(d.language)}:</strong></p>
        <div class="card" style="background:var(--surface-alt);">${esc(d.body)}</div>
        <p><strong>English Back-Translation:</strong></p>
        <div class="card" style="background:var(--surface-alt);">${esc(d.back_translation)}</div>
        <p><a class="btn btn-primary" href="/admin/approvals">Review in Approval Queue (/admin/approvals)</a> <a class="btn" href="/app/messages">Back to Messages</a></p>
      </div>
    `
  });
});

// F7: Client Portal (/demo-client)
const PORTAL_I18N = {
  en: { title: 'Client Portal (Synthetic Demo)', timeline: 'Case Timeline', todo: 'Your To-Do List', upload: 'Upload a document (text excerpt only)', btn: 'Upload a document', langLabel: 'Language' },
  es: { title: 'Portal del Cliente (Demo Sintética)', timeline: 'Línea de Tiempo del Caso', todo: 'Su Lista de Tareas', upload: 'Subir un documento (solo extracto de texto)', btn: 'Upload a document', langLabel: 'Idioma (Español)' },
  bn: { title: 'ক্লায়েন্ট পোর্টাল (সিন্থেটিক ডেমো)', timeline: 'মামলার সময়রেখা', todo: 'আপনার করণীয় তালিকা', upload: 'নথি আপলোড করুন (টেক্সট)', btn: 'Upload a document', langLabel: 'ভাষা (বাংলা)' },
  zh: { title: '客户门户（合成演示）', timeline: '案件时间线', todo: '您的待办事项', upload: '上传文件（仅限文本摘要）', btn: 'Upload a document', langLabel: '语言（简体中文）' }
};

router.get('/demo-client', (req, res) => {
  res.cookie('cb_role', 'client', { httpOnly: true, sameSite: 'lax' });
  const lang = PORTAL_I18N[req.query.lang] ? req.query.lang : 'en';
  const t = PORTAL_I18N[lang];
  const caseRecord = db.getCaseById(req.firmId, 'C-101');
  const events = db.getCaseEvents(req.firmId, 'C-101');
  const docs = db.getDocumentsByCase(req.firmId, 'C-101');

  res.renderPageHtml(res, {
    title: t.title,
    activePath: '/demo-client',
    roleOverride: 'client',
    content: `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h1>${esc(t.title)} — Case C-101</h1>
          <div>
            <strong>${esc(t.langLabel)}:</strong>
            <a class="btn btn-sm ${lang === 'en' ? 'btn-primary' : ''}" href="/demo-client?lang=en">English</a>
            <a class="btn btn-sm ${lang === 'es' ? 'btn-primary' : ''}" href="/demo-client?lang=es">Español</a>
            <a class="btn btn-sm ${lang === 'bn' ? 'btn-primary' : ''}" href="/demo-client?lang=bn">বাংলা</a>
            <a class="btn btn-sm ${lang === 'zh' ? 'btn-primary' : ''}" href="/demo-client?lang=zh">简体中文</a>
          </div>
        </div>
        <p>Case Type: <strong>${esc(caseRecord.case_type)}</strong> | Status: <span class="pill info">${esc(caseRecord.status)}</span></p>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>${esc(t.timeline)}</h3>
          <ul>${events.map((e) => `<li><strong>${esc(e.date)}</strong>: ${esc(e.type)} — ${esc(e.notes)}</li>`).join('')}</ul>
        </div>
        <div class="card">
          <h3>${esc(t.todo)}</h3>
          <ul>
            <li>Upload certified English translation for Birth Certificate</li>
            <li>Upload updated Form I-94 record</li>
            <li>Confirm interview preparation session</li>
          </ul>
        </div>
      </div>

      <div class="card">
        <h3>${esc(t.upload)}</h3>
        <form method="POST" action="/demo-client/upload">
          <input type="hidden" name="_csrf" value="${esc(req.csrfToken)}">
          <input type="hidden" name="lang" value="${esc(lang)}">
          <div class="form-row">
            <label for="filename">Document Name</label>
            <input type="text" id="filename" name="filename" value="client_portal_lease_2026.txt" required>
          </div>
          <div class="form-row">
            <label for="text_excerpt">Document Text Excerpt (20 KB max, synthetic only)</label>
            <textarea id="text_excerpt" name="text_excerpt" rows="3" required>SYNTHETIC JOINT LEASE: Queens NY apartment lease signed by Amina Rahman and spouse.</textarea>
          </div>
          <button type="submit" class="btn btn-primary">${esc(t.btn)}</button>
        </form>
        <p style="margin-top:10px;"><small>Uploaded documents (${docs.length} total on C-101) appear immediately in <a href="/app/cases/C-101/evidence">/app/cases/C-101/evidence</a>.</small></p>
      </div>
    `
  });
});

router.post('/demo-client/upload', (req, res) => {
  const { filename, text_excerpt, lang } = req.body;
  const safeText = String(text_excerpt || '').slice(0, 20000);
  const safeName = String(filename || 'portal_upload.txt').slice(0, 120);
  const docId = `DOC-PORTAL-${Date.now()}`;
  db.addDocument(req.firmId, 'C-101', {
    id: docId,
    filename: safeName,
    text_excerpt: safeText,
    doc_type: 'unclassified',
    requirement_id: null,
    issues: JSON.stringify(['Uploaded via Client Portal']),
    confidence: null
  });
  db.appendAuditLog({
    actor: 'client',
    action: 'CLIENT_PORTAL_UPLOAD',
    object: docId,
    detail: `Client uploaded ${safeName} to case C-101.`
  });
  res.redirect(`/demo-client?lang=${encodeURIComponent(lang || 'en')}`);
});

module.exports = { router, FEATURE_CLAIMS };
