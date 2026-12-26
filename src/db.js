const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildSeedData } = require('./data/seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const JSON_STORE_PATH = path.join(DATA_DIR, 'casebridge-store.json');
const SQLITE_PATH = path.join(DATA_DIR, 'casebridge.db');
const TEST_RESULTS_PATH = path.join(DATA_DIR, 'test-results.json');

let BetterSqlite3 = null;
try {
  BetterSqlite3 = require('better-sqlite3');
} catch (_err) {
  BetterSqlite3 = null;
}

class CaseBridgeDB {
  constructor() {
    this.backend = 'json';
    this.sqlite = null;
    this.store = null;
  }

  init() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (BetterSqlite3) {
      try {
        if (fs.existsSync(SQLITE_PATH)) {
          fs.unlinkSync(SQLITE_PATH);
        }
        this.sqlite = new BetterSqlite3(SQLITE_PATH);
        this.backend = 'sqlite';
        this._initSqliteSchema();
        this._seedSqlite();
        this._loadTestResultsFromFile();
        return;
      } catch (_err) {
        this.sqlite = null;
        this.backend = 'json';
      }
    }

    this._initJsonStore();
    this._loadTestResultsFromFile();
  }

  _initSqliteSchema() {
    this.sqlite.exec(`
      CREATE TABLE firms (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE users (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, language TEXT NOT NULL);
      CREATE TABLE clients (
        id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, name TEXT NOT NULL,
        first_name TEXT, last_name TEXT, country_of_origin TEXT NOT NULL,
        preferred_language TEXT NOT NULL, a_number TEXT, dob TEXT, i94_number TEXT,
        current_status TEXT, consent_flags TEXT NOT NULL
      );
      CREATE TABLE cases (
        id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, client_id TEXT NOT NULL,
        case_type TEXT NOT NULL, status TEXT NOT NULL, attorney_id TEXT NOT NULL,
        priority_date TEXT, receipt_number TEXT, relationship TEXT,
        eligibility_category TEXT, ead_reason TEXT
      );
      CREATE TABLE case_events (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, type TEXT NOT NULL, date TEXT NOT NULL, notes TEXT);
      CREATE TABLE deadlines (
        id TEXT PRIMARY KEY, case_id TEXT NOT NULL, rule_id TEXT NOT NULL,
        trigger_date TEXT NOT NULL, mailed INTEGER NOT NULL, due_date TEXT NOT NULL,
        internal_date TEXT NOT NULL, override_reason TEXT
      );
      CREATE TABLE documents (
        id TEXT PRIMARY KEY, case_id TEXT NOT NULL, filename TEXT NOT NULL,
        text_excerpt TEXT NOT NULL, doc_type TEXT, requirement_id TEXT,
        issues TEXT, confidence REAL
      );
      CREATE TABLE checklists (id TEXT PRIMARY KEY, case_type TEXT NOT NULL, form_code TEXT, items TEXT NOT NULL);
      CREATE TABLE forms (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, form_code TEXT NOT NULL, field_map TEXT NOT NULL, status TEXT NOT NULL);
      CREATE TABLE messages (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, language TEXT NOT NULL, body TEXT NOT NULL, back_translation TEXT, status TEXT NOT NULL);
      CREATE TABLE interview_banks (id TEXT PRIMARY KEY, case_type TEXT NOT NULL, questions TEXT NOT NULL);
      CREATE TABLE rules (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, trigger_event TEXT NOT NULL,
        period INTEGER NOT NULL, unit TEXT NOT NULL, mail_rule INTEGER NOT NULL,
        citation_text TEXT NOT NULL, effective_date TEXT NOT NULL,
        last_reviewed_date TEXT NOT NULL, verify_flag INTEGER NOT NULL
      );
      CREATE TABLE ai_runs (
        id TEXT PRIMARY KEY, agent TEXT NOT NULL, prompt_version TEXT NOT NULL,
        input_refs TEXT NOT NULL, output TEXT NOT NULL, schema_ok INTEGER NOT NULL,
        guardrail_ok INTEGER NOT NULL, human_decision TEXT, latency_ms INTEGER NOT NULL, mode TEXT NOT NULL
      );
      CREATE TABLE audit_log (
        id TEXT PRIMARY KEY, ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
        object TEXT NOT NULL, detail TEXT NOT NULL, prev_hash TEXT NOT NULL, hash TEXT NOT NULL
      );
      CREATE TABLE test_results (
        id TEXT PRIMARY KEY, suite TEXT NOT NULL, name TEXT NOT NULL,
        expected TEXT NOT NULL, actual TEXT NOT NULL, pass INTEGER NOT NULL, run_at TEXT NOT NULL
      );
      CREATE TABLE settings (firm_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (firm_id, key));
    `);
  }

  _seedSqlite() {
    const seed = buildSeedData();
    const insertMany = (table, rows) => {
      if (!rows.length) return;
      const cols = Object.keys(rows[0]);
      const placeholders = cols.map(() => '?').join(',');
      const stmt = this.sqlite.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${placeholders})`);
      const tx = this.sqlite.transaction((items) => {
        for (const item of items) {
          stmt.run(...cols.map((c) => item[c] ?? null));
        }
      });
      tx(rows);
    };

    for (const [table, rows] of Object.entries(seed)) {
      insertMany(table, rows);
    }

    this.appendAuditLog({
      actor: 'system',
      action: 'SYSTEM_SEED',
      object: 'database',
      detail: 'Recreated and reseeded synthetic demo database at startup.'
    });
  }

  _initJsonStore() {
    const seed = buildSeedData();
    this.store = {
      ...seed,
      ai_runs: [],
      audit_log: [],
      test_results: []
    };
    this._persistJson();
    this.appendAuditLog({
      actor: 'system',
      action: 'SYSTEM_SEED',
      object: 'database',
      detail: 'Recreated and reseeded synthetic demo JSON store at startup.'
    });
  }

  _persistJson() {
    if (this.backend === 'json') {
      fs.writeFileSync(JSON_STORE_PATH, JSON.stringify(this.store, null, 2), 'utf8');
    }
  }

  _loadTestResultsFromFile() {
    if (!fs.existsSync(TEST_RESULTS_PATH)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(TEST_RESULTS_PATH, 'utf8'));
      const rows = Array.isArray(raw.results) ? raw.results : [];
      this.replaceTestResults(rows);
    } catch (_err) {
      // ignore invalid file
    }
  }

  getTableCounts() {
    const tables = [
      'firms', 'users', 'clients', 'cases', 'case_events', 'deadlines',
      'documents', 'checklists', 'forms', 'messages', 'interview_banks',
      'rules', 'ai_runs', 'audit_log', 'test_results', 'settings'
    ];
    const counts = {};
    for (const t of tables) {
      if (this.backend === 'sqlite') {
        counts[t] = this.sqlite.prepare(`SELECT COUNT(*) as c FROM ${t}`).get().c;
      } else {
        counts[t] = (this.store[t] || []).length;
      }
    }
    return counts;
  }

  // Tenant-isolated firm queries
  getFirm(firmId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM firms WHERE id = ?').get(firmId) || null;
    }
    return this.store.firms.find((f) => f.id === firmId) || null;
  }

  getUsersByFirm(firmId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM users WHERE firm_id = ?').all(firmId);
    }
    return this.store.users.filter((u) => u.firm_id === firmId);
  }

  updateUserRole(firmId, userId, newRole) {
    if (this.backend === 'sqlite') {
      const res = this.sqlite.prepare('UPDATE users SET role = ? WHERE id = ? AND firm_id = ?').run(newRole, userId, firmId);
      return res.changes > 0;
    }
    const u = this.store.users.find((x) => x.id === userId && x.firm_id === firmId);
    if (!u) return false;
    u.role = newRole;
    this._persistJson();
    return true;
  }

  getClientsByFirm(firmId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM clients WHERE firm_id = ? ORDER BY id').all(firmId);
    }
    return this.store.clients.filter((c) => c.firm_id === firmId);
  }

  getClientById(firmId, clientId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM clients WHERE firm_id = ? AND id = ?').get(firmId, clientId) || null;
    }
    return this.store.clients.find((c) => c.firm_id === firmId && c.id === clientId) || null;
  }

  deleteClientData(firmId, clientId) {
    const client = this.getClientById(firmId, clientId);
    if (!client) return false;
    if (this.backend === 'sqlite') {
      const cases = this.getCasesByFirm(firmId).filter((c) => c.client_id === clientId);
      for (const cs of cases) {
        this.sqlite.prepare('DELETE FROM case_events WHERE case_id = ?').run(cs.id);
        this.sqlite.prepare('DELETE FROM deadlines WHERE case_id = ?').run(cs.id);
        this.sqlite.prepare('DELETE FROM documents WHERE case_id = ?').run(cs.id);
        this.sqlite.prepare('DELETE FROM forms WHERE case_id = ?').run(cs.id);
        this.sqlite.prepare('DELETE FROM messages WHERE case_id = ?').run(cs.id);
        this.sqlite.prepare('DELETE FROM cases WHERE id = ? AND firm_id = ?').run(cs.id, firmId);
      }
      this.sqlite.prepare('DELETE FROM clients WHERE id = ? AND firm_id = ?').run(clientId, firmId);
      return true;
    }
    const caseIds = new Set(this.store.cases.filter((c) => c.firm_id === firmId && c.client_id === clientId).map((c) => c.id));
    this.store.case_events = this.store.case_events.filter((x) => !caseIds.has(x.case_id));
    this.store.deadlines = this.store.deadlines.filter((x) => !caseIds.has(x.case_id));
    this.store.documents = this.store.documents.filter((x) => !caseIds.has(x.case_id));
    this.store.forms = this.store.forms.filter((x) => !caseIds.has(x.case_id));
    this.store.messages = this.store.messages.filter((x) => !caseIds.has(x.case_id));
    this.store.cases = this.store.cases.filter((c) => !(c.firm_id === firmId && c.client_id === clientId));
    this.store.clients = this.store.clients.filter((c) => !(c.firm_id === firmId && c.id === clientId));
    this._persistJson();
    return true;
  }

  getCasesByFirm(firmId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM cases WHERE firm_id = ? ORDER BY id').all(firmId);
    }
    return this.store.cases.filter((c) => c.firm_id === firmId);
  }

  getCaseById(firmId, caseId) {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM cases WHERE firm_id = ? AND id = ?').get(firmId, caseId) || null;
    }
    return this.store.cases.find((c) => c.firm_id === firmId && c.id === caseId) || null;
  }

  createCase(firmId, newCase) {
    const record = { ...newCase, firm_id: firmId };
    if (this.backend === 'sqlite') {
      const cols = Object.keys(record);
      this.sqlite.prepare(`INSERT INTO cases (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => record[c] ?? null));
      return record;
    }
    this.store.cases.push(record);
    this._persistJson();
    return record;
  }

  getCaseEvents(firmId, caseId) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return [];
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM case_events WHERE case_id = ? ORDER BY date').all(caseId);
    }
    return this.store.case_events.filter((e) => e.case_id === caseId);
  }

  getDeadlinesByFirm(firmId) {
    const firmCases = new Set(this.getCasesByFirm(firmId).map((c) => c.id));
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM deadlines').all().filter((d) => firmCases.has(d.case_id));
    }
    return this.store.deadlines.filter((d) => firmCases.has(d.case_id));
  }

  getDeadlineById(firmId, deadlineId) {
    const all = this.getDeadlinesByFirm(firmId);
    return all.find((d) => d.id === deadlineId) || null;
  }

  updateDeadline(firmId, deadlineId, fields) {
    const existing = this.getDeadlineById(firmId, deadlineId);
    if (!existing) return null;
    const updated = { ...existing, ...fields };
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('UPDATE deadlines SET trigger_date = ?, mailed = ?, due_date = ?, internal_date = ?, override_reason = ? WHERE id = ?')
        .run(updated.trigger_date, updated.mailed, updated.due_date, updated.internal_date, updated.override_reason, deadlineId);
      return updated;
    }
    const idx = this.store.deadlines.findIndex((d) => d.id === deadlineId);
    if (idx !== -1) {
      this.store.deadlines[idx] = updated;
      this._persistJson();
    }
    return updated;
  }

  getDocumentsByCase(firmId, caseId) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return [];
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM documents WHERE case_id = ?').all(caseId);
    }
    return this.store.documents.filter((d) => d.case_id === caseId);
  }

  addDocument(firmId, caseId, doc) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return null;
    const record = { ...doc, case_id: caseId };
    if (this.backend === 'sqlite') {
      const cols = Object.keys(record);
      this.sqlite.prepare(`INSERT INTO documents (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => record[c] ?? null));
      return record;
    }
    this.store.documents.push(record);
    this._persistJson();
    return record;
  }

  updateDocumentClassification(firmId, caseId, docId, { doc_type, requirement_id, issues, confidence }) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return false;
    const issuesStr = typeof issues === 'string' ? issues : JSON.stringify(issues || []);
    if (this.backend === 'sqlite') {
      const res = this.sqlite.prepare('UPDATE documents SET doc_type = ?, requirement_id = ?, issues = ?, confidence = ? WHERE id = ? AND case_id = ?')
        .run(doc_type, requirement_id, issuesStr, confidence, docId, caseId);
      return res.changes > 0;
    }
    const doc = this.store.documents.find((d) => d.id === docId && d.case_id === caseId);
    if (!doc) return false;
    doc.doc_type = doc_type;
    doc.requirement_id = requirement_id;
    doc.issues = issuesStr;
    doc.confidence = confidence;
    this._persistJson();
    return true;
  }

  getChecklists() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM checklists').all();
    }
    return this.store.checklists;
  }

  getFormsByCase(firmId, caseId) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return [];
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM forms WHERE case_id = ?').all(caseId);
    }
    return this.store.forms.filter((f) => f.case_id === caseId);
  }

  saveForm(firmId, caseId, formRecord) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return null;
    if (this.backend === 'sqlite') {
      const existing = this.sqlite.prepare('SELECT id FROM forms WHERE id = ?').get(formRecord.id);
      if (existing) {
        this.sqlite.prepare('UPDATE forms SET field_map = ?, status = ? WHERE id = ?').run(formRecord.field_map, formRecord.status, formRecord.id);
      } else {
        this.sqlite.prepare('INSERT INTO forms (id, case_id, form_code, field_map, status) VALUES (?, ?, ?, ?, ?)')
          .run(formRecord.id, caseId, formRecord.form_code, formRecord.field_map, formRecord.status);
      }
      return formRecord;
    }
    const idx = this.store.forms.findIndex((f) => f.id === formRecord.id);
    if (idx !== -1) this.store.forms[idx] = formRecord;
    else this.store.forms.push(formRecord);
    this._persistJson();
    return formRecord;
  }

  getMessagesByFirm(firmId) {
    const firmCases = new Set(this.getCasesByFirm(firmId).map((c) => c.id));
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM messages').all().filter((m) => firmCases.has(m.case_id));
    }
    return this.store.messages.filter((m) => firmCases.has(m.case_id));
  }

  addMessage(firmId, caseId, msg) {
    const cs = this.getCaseById(firmId, caseId);
    if (!cs) return null;
    const record = { ...msg, case_id: caseId };
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('INSERT INTO messages (id, case_id, language, body, back_translation, status) VALUES (?, ?, ?, ?, ?, ?)')
        .run(record.id, caseId, record.language, record.body, record.back_translation, record.status);
      return record;
    }
    this.store.messages.push(record);
    this._persistJson();
    return record;
  }

  updateMessageStatus(firmId, msgId, status) {
    const msgs = this.getMessagesByFirm(firmId);
    if (!msgs.find((m) => m.id === msgId)) return false;
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('UPDATE messages SET status = ? WHERE id = ?').run(status, msgId);
      return true;
    }
    const m = this.store.messages.find((x) => x.id === msgId);
    if (m) {
      m.status = status;
      this._persistJson();
      return true;
    }
    return false;
  }

  getInterviewBanks() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM interview_banks').all();
    }
    return this.store.interview_banks;
  }

  getRules() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM rules ORDER BY id').all();
    }
    return this.store.rules;
  }

  updateRule(ruleId, { period, mail_rule, citation_text, last_reviewed_date }) {
    if (this.backend === 'sqlite') {
      const res = this.sqlite.prepare('UPDATE rules SET period = ?, mail_rule = ?, citation_text = ?, last_reviewed_date = ? WHERE id = ?')
        .run(Number(period), Number(mail_rule), citation_text, last_reviewed_date, ruleId);
      return res.changes > 0;
    }
    const r = this.store.rules.find((x) => x.id === ruleId);
    if (!r) return false;
    r.period = Number(period);
    r.mail_rule = Number(mail_rule);
    r.citation_text = citation_text;
    r.last_reviewed_date = last_reviewed_date;
    this._persistJson();
    return true;
  }

  getSetting(firmId, key, defaultVal = null) {
    if (this.backend === 'sqlite') {
      const row = this.sqlite.prepare('SELECT value FROM settings WHERE firm_id = ? AND key = ?').get(firmId, key);
      return row ? row.value : defaultVal;
    }
    const s = this.store.settings.find((x) => x.firm_id === firmId && x.key === key);
    return s ? s.value : defaultVal;
  }

  setSetting(firmId, key, value) {
    const valStr = typeof value === 'string' ? value : JSON.stringify(value);
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('INSERT INTO settings (firm_id, key, value) VALUES (?, ?, ?) ON CONFLICT(firm_id, key) DO UPDATE SET value = excluded.value')
        .run(firmId, key, valStr);
      return;
    }
    const idx = this.store.settings.findIndex((x) => x.firm_id === firmId && x.key === key);
    if (idx !== -1) this.store.settings[idx].value = valStr;
    else this.store.settings.push({ firm_id: firmId, key, value: valStr });
    this._persistJson();
  }

  logAiRun(run) {
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('INSERT INTO ai_runs (id, agent, prompt_version, input_refs, output, schema_ok, guardrail_ok, human_decision, latency_ms, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(run.id, run.agent, run.prompt_version, run.input_refs, run.output, run.schema_ok ? 1 : 0, run.guardrail_ok ? 1 : 0, run.human_decision || null, run.latency_ms, run.mode);
      return run;
    }
    this.store.ai_runs.push(run);
    this._persistJson();
    return run;
  }

  getAiRuns() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM ai_runs ORDER BY rowid DESC LIMIT 100').all();
    }
    return [...this.store.ai_runs].reverse().slice(0, 100);
  }

  appendAuditLog({ actor, action, object, detail }) {
    const ts = new Date().toISOString();
    const logs = this.getAuditLogRaw();
    const prevHash = logs.length > 0 ? logs[logs.length - 1].hash : 'GENESIS';
    const id = `AUD-${String(logs.length + 1).padStart(5, '0')}`;
    const payload = `${id}|${ts}|${actor}|${action}|${object}|${detail}|${prevHash}`;
    const hash = crypto.createHash('sha256').update(payload).digest('hex');
    const entry = { id, ts, actor, action, object, detail, prev_hash: prevHash, hash };

    if (this.backend === 'sqlite') {
      this.sqlite.prepare('INSERT INTO audit_log (id, ts, actor, action, object, detail, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, ts, actor, action, object, detail, prevHash, hash);
    } else {
      this.store.audit_log.push(entry);
      this._persistJson();
    }
    return entry;
  }

  getAuditLogRaw() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM audit_log ORDER BY rowid ASC').all();
    }
    return this.store.audit_log;
  }

  verifyAuditChain() {
    const rows = this.getAuditLogRaw();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const expectedPrev = i === 0 ? 'GENESIS' : rows[i - 1].hash;
      if (r.prev_hash !== expectedPrev) {
        return { valid: false, brokenAt: r.id, reason: 'prev_hash mismatch' };
      }
      const payload = `${r.id}|${r.ts}|${r.actor}|${r.action}|${r.object}|${r.detail}|${r.prev_hash}`;
      const expectedHash = crypto.createHash('sha256').update(payload).digest('hex');
      if (r.hash !== expectedHash) {
        return { valid: false, brokenAt: r.id, reason: 'hash mismatch' };
      }
    }
    return { valid: true, count: rows.length };
  }

  replaceTestResults(results) {
    if (this.backend === 'sqlite') {
      this.sqlite.prepare('DELETE FROM test_results').run();
      const stmt = this.sqlite.prepare('INSERT INTO test_results (id, suite, name, expected, actual, pass, run_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const tx = this.sqlite.transaction((items) => {
        for (const r of items) {
          stmt.run(r.id, r.suite, r.name, String(r.expected), String(r.actual), r.pass ? 1 : 0, r.run_at);
        }
      });
      tx(results);
      return;
    }
    this.store.test_results = results;
    this._persistJson();
  }

  getTestResults() {
    if (this.backend === 'sqlite') {
      return this.sqlite.prepare('SELECT * FROM test_results').all();
    }
    return this.store.test_results;
  }
}

const db = new CaseBridgeDB();
module.exports = { db, TEST_RESULTS_PATH };
