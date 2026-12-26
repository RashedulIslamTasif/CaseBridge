(function () {
  // 5-step Guided Tour starting at /
  const tourEl = document.getElementById('guided-tour');
  if (tourEl) {
    const steps = [
      { title: '1. Synthetic Demo Workspace', text: 'CaseBridge assists NYC immigration attorneys, paralegals, and clients. All data is 100% synthetic.' },
      { title: '2. Intake & Triage (F1)', text: 'Try /app/intake with Client 3 to get deterministic checklists and AI risk flags.' },
      { title: '3. Deterministic Deadlines (F2)', text: 'Visit /app/deadlines to see 8 CFR 1.2 business-day rolling and internal safe dates.' },
      { title: '4. Human-in-the-Loop Approvals (F8)', text: 'AI never sends client messages or overrides deadlines without attorney approval at /admin/approvals.' },
      { title: '5. Live AI & Route Audit (F9)', text: 'Run all 26+ AI/deadline/fairness/security tests and live route checks at /audit.' }
    ];
    let idx = Number(sessionStorage.getItem('cb_tour_step') || '0');
    const dismissed = sessionStorage.getItem('cb_tour_dismissed') === '1';
    if (!dismissed && (window.location.pathname === '/' || idx > 0)) {
      tourEl.style.display = 'block';
    }
    const renderStep = () => {
      const s = steps[idx] || steps[0];
      const titleEl = tourEl.querySelector('.tour-title');
      const bodyEl = tourEl.querySelector('.tour-body');
      const countEl = tourEl.querySelector('.tour-count');
      if (titleEl) titleEl.textContent = s.title;
      if (bodyEl) bodyEl.textContent = s.text;
      if (countEl) countEl.textContent = `${idx + 1} / ${steps.length}`;
    };
    renderStep();
    const nextBtn = tourEl.querySelector('[data-tour-next]');
    const prevBtn = tourEl.querySelector('[data-tour-prev]');
    const closeBtn = tourEl.querySelector('[data-tour-close]');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        idx = (idx + 1) % steps.length;
        sessionStorage.setItem('cb_tour_step', String(idx));
        renderStep();
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        idx = (idx - 1 + steps.length) % steps.length;
        sessionStorage.setItem('cb_tour_step', String(idx));
        renderStep();
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        sessionStorage.setItem('cb_tour_dismissed', '1');
        tourEl.style.display = 'none';
      });
    }
  }

  // Presentation 12-slide keyboard navigation
  const deck = document.getElementById('presentation-deck');
  if (deck) {
    const slides = Array.from(deck.querySelectorAll('.slide'));
    let cur = 0;
    const counter = document.getElementById('slide-counter');
    const showSlide = (n) => {
      cur = Math.max(0, Math.min(slides.length - 1, n));
      slides.forEach((el, i) => { el.style.display = i === cur ? 'block' : 'none'; });
      if (counter) counter.textContent = `Slide ${cur + 1} of ${slides.length}`;
    };
    showSlide(0);
    const prev = document.getElementById('slide-prev');
    const next = document.getElementById('slide-next');
    if (prev) prev.addEventListener('click', () => showSlide(cur - 1));
    if (next) next.addEventListener('click', () => showSlide(cur + 1));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') showSlide(cur + 1);
      if (e.key === 'ArrowLeft') showSlide(cur - 1);
    });
  }

  // Audit route self-test (Section 6)
  const routeTestBtn = document.getElementById('run-route-selftest');
  const routeTestOut = document.getElementById('route-selftest-output');
  if (routeTestBtn && routeTestOut) {
    const routes = [
      '/', '/app', '/app/intake', '/app/deadlines', '/app/cases/C-101/evidence',
      '/app/cases/C-101/forms', '/app/interview', '/app/messages', '/features',
      '/demo-user', '/demo-admin', '/demo-client', '/admin', '/admin/approvals',
      '/data', '/security', '/architecture', '/presentation', '/pitchdeck',
      '/launch', '/audit', '/responsible-ai', '/health', '/status'
    ];
    routeTestBtn.addEventListener('click', async () => {
      routeTestOut.innerHTML = '<p>Running live route checks...</p>';
      const rows = [];
      for (const r of routes) {
        try {
          const res = await fetch(r, { credentials: 'omit' });
          rows.push(`<tr><td><code>${r}</code></td><td>${res.status}</td><td>${res.status === 200 ? '<span class="pill green">PASS</span>' : '<span class="pill red">FAIL</span>'}</td></tr>`);
        } catch (err) {
          rows.push(`<tr><td><code>${r}</code></td><td>ERR</td><td><span class="pill red">FAIL</span></td></tr>`);
        }
      }
      routeTestOut.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Route</th><th>HTTP Status</th><th>Result</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    });
  }
})();
