const { RULES } = require('../data/rules');

// Independent hand-verified test literals (never computed via calculateDeadline)
const HAND_VERIFIED_LITERALS = [
  {
    id: 'LIT-A',
    label: 'R1, notice 2026-03-02, not mailed -> raw 2026-05-25 (Memorial Day) -> due 2026-05-26',
    rule_id: 'R1',
    trigger_date: '2026-03-02',
    mailed: false,
    expected_due_date: '2026-05-26'
  },
  {
    id: 'LIT-B',
    label: 'R2, notice 2026-06-10, not mailed -> due 2026-07-10',
    rule_id: 'R2',
    trigger_date: '2026-06-10',
    mailed: false,
    expected_due_date: '2026-07-10'
  },
  {
    id: 'LIT-C',
    label: 'R3 + R4, decision 2026-09-01, mailed -> raw 2026-10-04 (Sunday) -> due 2026-10-05',
    rule_id: 'R3',
    trigger_date: '2026-09-01',
    mailed: true,
    expected_due_date: '2026-10-05'
  }
];

function parseIsoDate(str) {
  if (!str || typeof str !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function formatIsoDate(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUTC(dt, days) {
  const out = new Date(dt.getTime());
  out.setUTCDate(out.getUTCDate() + days);
  return out;
}

function addMonthsUTC(dt, months) {
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth();
  const d = dt.getUTCDate();
  const target = new Date(Date.UTC(y, m + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target;
}

function nthWeekdayOfMonth(year, monthIndex, weekday, nth) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, 1 + offset + (nth - 1) * 7));
}

function lastWeekdayOfMonth(year, monthIndex, weekday) {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, last.getUTCDate() - offset));
}

function observedFixedHoliday(year, monthIndex, day) {
  const dt = new Date(Date.UTC(year, monthIndex, day));
  const dow = dt.getUTCDay();
  if (dow === 6) return addDaysUTC(dt, -1); // Saturday -> Friday
  if (dow === 0) return addDaysUTC(dt, 1);  // Sunday -> Monday
  return dt;
}

function getUSFederalHolidays(year) {
  const holidays = [
    observedFixedHoliday(year, 0, 1),          // New Year's Day
    nthWeekdayOfMonth(year, 0, 1, 3),          // MLK Jr. Day (3rd Mon Jan)
    nthWeekdayOfMonth(year, 1, 1, 3),          // Washington's Birthday (3rd Mon Feb)
    lastWeekdayOfMonth(year, 4, 1),            // Memorial Day (Last Mon May)
    observedFixedHoliday(year, 5, 19),         // Juneteenth
    observedFixedHoliday(year, 6, 4),          // Independence Day
    nthWeekdayOfMonth(year, 8, 1, 1),          // Labor Day (1st Mon Sep)
    nthWeekdayOfMonth(year, 9, 1, 2),          // Columbus Day (2nd Mon Oct)
    observedFixedHoliday(year, 10, 11),        // Veterans Day
    nthWeekdayOfMonth(year, 10, 4, 4),         // Thanksgiving (4th Thu Nov)
    observedFixedHoliday(year, 11, 25)         // Christmas Day
  ];
  return new Set(holidays.map(formatIsoDate));
}

function isWeekendOrFederalHoliday(dt) {
  const dow = dt.getUTCDay();
  if (dow === 0 || dow === 6) return true;
  const iso = formatIsoDate(dt);
  const year = dt.getUTCFullYear();
  const holidays = new Set([
    ...getUSFederalHolidays(year - 1),
    ...getUSFederalHolidays(year),
    ...getUSFederalHolidays(year + 1)
  ]);
  return holidays.has(iso);
}

/**
 * Deterministic deadline calculation (8 CFR 1.2, 8 CFR 103.8(b)).
 * Never guesses missing inputs.
 */
function calculateDeadline({
  ruleId,
  triggerDate,
  mailed = false,
  bufferDays = 7,
  referenceDate = null,
  rulesMap = null
}) {
  if (!ruleId) {
    return { error: 'Cannot compute - attorney must enter rule_id' };
  }
  if (!triggerDate) {
    return { error: 'Cannot compute - attorney must enter trigger_date' };
  }
  const parsedTrigger = parseIsoDate(triggerDate);
  if (!parsedTrigger) {
    return { error: 'Cannot compute - attorney must enter valid YYYY-MM-DD trigger_date' };
  }

  const rule = rulesMap
    ? rulesMap.get(ruleId)
    : RULES.find((r) => r.id === ruleId);

  if (!rule) {
    return { error: `Cannot compute - attorney must enter valid rule_id (unknown ${ruleId})` };
  }

  const assumptions = [];
  let rawDue;
  if (rule.unit === 'months') {
    rawDue = addMonthsUTC(parsedTrigger, Number(rule.period));
    assumptions.push(`Applied ${rule.period} months from ${triggerDate} (${rule.citation_text}).`);
  } else {
    rawDue = addDaysUTC(parsedTrigger, Number(rule.period));
    assumptions.push(`Applied ${rule.period} days from ${triggerDate} (${rule.citation_text}).`);
  }

  const mailRuleEligible = ['R1', 'R2', 'R3', 'R10'].includes(rule.id);
  if (mailed && mailRuleEligible) {
    rawDue = addDaysUTC(rawDue, 3);
    assumptions.push('Added +3 days under R4 mail rule (8 CFR 103.8(b)).');
  } else if (mailed && !mailRuleEligible) {
    assumptions.push('Mailed flag noted; R4 +3 day mail rule applies only to R1-R3 and R10.');
  } else {
    assumptions.push('Not served by mail (+0 days).');
  }

  let due = new Date(rawDue.getTime());
  let rolled = false;
  while (isWeekendOrFederalHoliday(due)) {
    due = addDaysUTC(due, 1);
    rolled = true;
  }
  if (rolled) {
    assumptions.push(`Raw date ${formatIsoDate(rawDue)} fell on weekend/federal holiday; rolled to next business day ${formatIsoDate(due)} (8 CFR 1.2).`);
  }

  const safeBuffer = Number.isFinite(Number(bufferDays)) ? Number(bufferDays) : 7;
  const internalDt = addDaysUTC(due, -safeBuffer);
  assumptions.push(`Internal safe date set ${safeBuffer} days before due date.`);

  const refDt = referenceDate ? parseIsoDate(referenceDate) : parseIsoDate(new Date().toISOString().slice(0, 10));
  const daysLeft = Math.round((due.getTime() - refDt.getTime()) / 86400000);

  let status = 'green';
  if (daysLeft <= 7) status = 'red';
  else if (daysLeft <= 21) status = 'amber';

  return {
    rule_id: rule.id,
    rule_name: rule.name,
    citation_text: rule.citation_text,
    trigger_date: formatIsoDate(parsedTrigger),
    raw_due_date: formatIsoDate(rawDue),
    due_date: formatIsoDate(due),
    internal_date: formatIsoDate(internalDt),
    days_left: daysLeft,
    status,
    assumptions
  };
}

module.exports = {
  HAND_VERIFIED_LITERALS,
  calculateDeadline,
  parseIsoDate,
  formatIsoDate,
  isWeekendOrFederalHoliday,
  getUSFederalHolidays
};
