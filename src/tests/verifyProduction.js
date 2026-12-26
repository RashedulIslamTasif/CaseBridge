const http = require('http');
const { createApp } = require('../server');

const ROUTES = [
  '/', '/app', '/app/intake', '/app/deadlines', '/app/cases/C-101/evidence',
  '/app/cases/C-101/forms', '/app/interview', '/app/messages', '/features',
  '/demo-user', '/demo-admin', '/demo-client', '/admin', '/admin/approvals',
  '/data', '/security', '/architecture', '/presentation', '/pitchdeck',
  '/launch', '/audit', '/responsible-ai', '/health', '/status'
];

async function runVerification() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`Production verification server on ${baseUrl} (NODE_ENV=${process.env.NODE_ENV})`);

  let routeFailures = 0;
  for (const r of ROUTES) {
    const res = await fetch(`${baseUrl}${r}`);
    const body = await res.text();
    const ok = res.status === 200 && body.length > 50;
    if (!ok) routeFailures++;
    console.log(`ROUTE ${r} -> HTTP ${res.status} (${body.length} bytes) [${ok ? 'PASS' : 'FAIL'}]`);
  }

  // Helper for CSRF POSTs
  async function getCsrfAndCookie(path) {
    const res = await fetch(`${baseUrl}${path}`);
    const html = await res.text();
    const setCookie = res.headers.get('set-cookie') || '';
    const mCookie = /cb_csrf=([^;]+)/.exec(setCookie);
    const mInput = /name="_csrf" value="([^"]+)"/.exec(html);
    return {
      cookie: mCookie ? `cb_csrf=${mCookie[1]}` : '',
      csrf: mInput ? mInput[1] : ''
    };
  }

  // F1: Intake & triage
  const f1Tok = await getCsrfAndCookie('/app/intake');
  const f1Res = await fetch(`${baseUrl}/app/intake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f1Tok.cookie },
    body: new URLSearchParams({ _csrf: f1Tok.csrf, client_id: 'CL-003', intake_notes: 'Married to US citizen, seeking green card.' })
  });
  const f1Html = await f1Res.text();
  console.log(`F1 Intake & Triage: ${f1Res.status === 200 && f1Html.includes('Attorney approves - open case') ? 'PASS' : 'FAIL'}`);

  // F2: Deadline engine C-104 Recalculate
  const f2Res = await fetch(`${baseUrl}/app/deadlines?case_id=C-104&recalc=1`);
  const f2Html = await f2Res.text();
  console.log(`F2 Deadline Engine C-104: ${f2Res.status === 200 && f2Html.includes('Recalculated Case C-104') ? 'PASS' : 'FAIL'}`);

  // F3: Evidence organizer C-101 Classify 12 documents
  const f3Tok = await getCsrfAndCookie('/app/cases/C-101/evidence');
  const f3Res = await fetch(`${baseUrl}/app/cases/C-101/evidence/classify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f3Tok.cookie },
    body: new URLSearchParams({ _csrf: f3Tok.csrf })
  });
  const f3Html = await f3Res.text();
  console.log(`F3 Evidence Organizer C-101: ${f3Res.status === 200 && f3Html.includes('needs human review') && f3Html.includes('Name spelling mismatch') ? 'PASS' : 'FAIL'}`);

  // F4: Form draft generator I-765
  const f4Res = await fetch(`${baseUrl}/app/cases/C-101/forms?form=I-765&generate=1`);
  const f4Html = await f4Res.text();
  console.log(`F4 Form Draft I-765: ${f4Res.status === 200 && f4Html.includes('Draft - attorney review required - not an official filing') ? 'PASS' : 'FAIL'}`);

  // F5: AI Interview prep C-101
  const f5Tok = await getCsrfAndCookie('/app/interview?case_id=C-101&start=1');
  const f5Res = await fetch(`${baseUrl}/app/interview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f5Tok.cookie },
    body: new URLSearchParams({ _csrf: f5Tok.csrf, case_id: 'C-101', question: 'How did you meet?', answer: 'We met in 2024 and live in Manhattan.' })
  });
  const f5Html = await f5Res.text();
  console.log(`F5 Interview Prep C-101: ${f5Res.status === 200 && f5Html.includes('Consistency Check') ? 'PASS' : 'FAIL'}`);

  // F6: Multilingual client updates Bangla CL-005
  const f6Tok = await getCsrfAndCookie('/app/messages');
  const f6Res = await fetch(`${baseUrl}/app/messages/draft`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f6Tok.cookie },
    body: new URLSearchParams({ _csrf: f6Tok.csrf, client_id: 'CL-005', language: 'bn' })
  });
  const f6Html = await f6Res.text();
  console.log(`F6 Multilingual Bangla Update: ${f6Res.status === 200 && f6Html.includes('Pending attorney approval') && f6Html.includes('English Back-Translation') ? 'PASS' : 'FAIL'}`);

  // F7: Client Portal Spanish upload
  const f7Res = await fetch(`${baseUrl}/demo-client?lang=es`);
  const f7Html = await f7Res.text();
  console.log(`F7 Client Portal Spanish: ${f7Res.status === 200 && f7Html.includes('Línea de Tiempo del Caso') ? 'PASS' : 'FAIL'}`);

  // F8: Human approval queue
  const f8Tok = await getCsrfAndCookie('/admin/approvals');
  const f8MsgRes = await fetch(`${baseUrl}/admin/approvals/message/MSG-01`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f8Tok.cookie },
    body: new URLSearchParams({ _csrf: f8Tok.csrf, decision: 'approved', reason: 'Verified by attorney' })
  });
  const f8DlRes = await fetch(`${baseUrl}/admin/approvals/deadline/DL-11`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f8Tok.cookie },
    body: new URLSearchParams({ _csrf: f8Tok.csrf, decision: 'rejected', reason: 'Statutory deadline' })
  });
  console.log(`F8 Human Approval Queue: ${f8MsgRes.status === 200 && f8DlRes.status === 200 ? 'PASS' : 'FAIL'}`);

  // F9: Live AI tests on /audit
  const f9Tok = await getCsrfAndCookie('/audit');
  const f9Res = await fetch(`${baseUrl}/audit/run-tests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: f9Tok.cookie },
    body: new URLSearchParams({ _csrf: f9Tok.csrf })
  });
  const f9Html = await f9Res.text();
  console.log(`F9 Live AI Tests (/audit): ${f9Res.status === 200 && f9Html.includes('26/26 passed') ? 'PASS' : 'FAIL'}`);

  // F10: Caseload dashboard Red deadlines filter
  const f10Res = await fetch(`${baseUrl}/app?status=red`);
  const f10Html = await f10Res.text();
  console.log(`F10 Dashboard Red Deadlines: ${f10Res.status === 200 && f10Html.includes('Filtered: RED') && f10Html.includes('Estimate') ? 'PASS' : 'FAIL'}`);

  server.close();
  if (routeFailures > 0) process.exitCode = 1;
}

runVerification();
