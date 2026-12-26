// Synthetic & regulatory rule records (R1-R14)
// Every record includes verify_flag: true ("verify against current official source").

const RULES = [
  {
    id: 'R1',
    name: 'RFE response',
    trigger_event: 'RFE notice date',
    period: 84,
    unit: 'days',
    mail_rule: 1,
    citation_text: '8 CFR 103.2(b)(8)(iv) (max 12 weeks / 84 days)',
    effective_date: '2007-06-18',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R2',
    name: 'NOID response',
    trigger_event: 'NOID notice date',
    period: 30,
    unit: 'days',
    mail_rule: 1,
    citation_text: '8 CFR 103.2(b)(8)(iv) / USCIS Policy Manual (30 days)',
    effective_date: '2007-06-18',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R3',
    name: 'USCIS appeal/motion on Form I-290B',
    trigger_event: 'USCIS decision date',
    period: 30,
    unit: 'days',
    mail_rule: 1,
    citation_text: '8 CFR 103.3(a)(2)(i)',
    effective_date: '1994-01-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R4',
    name: 'Mail rule (service by mail)',
    trigger_event: 'Notice served by mail (applies to R1-R3 and R10)',
    period: 3,
    unit: 'days',
    mail_rule: 0,
    citation_text: '8 CFR 103.8(b)',
    effective_date: '2011-08-29',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R5',
    name: 'I-765 renewal earliest filing',
    trigger_event: 'EAD expiry date (180 days before expiry)',
    period: -180,
    unit: 'days',
    mail_rule: 0,
    citation_text: '8 CFR 274a.13(a) / USCIS I-765 Instructions',
    effective_date: '2017-01-17',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R6',
    name: 'F-1 OPT unemployment limit',
    trigger_event: 'OPT authorization start date (90 days OPT; 150 days STEM OPT total)',
    period: 90,
    unit: 'days',
    mail_rule: 0,
    citation_text: '8 CFR 214.2(f)(10)(ii)(E)',
    effective_date: '2016-05-10',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R7',
    name: 'OPT application window',
    trigger_event: 'Program end date (90 days before to 60 days after)',
    period: 60,
    unit: 'days',
    mail_rule: 0,
    citation_text: '8 CFR 214.2(f)(11)(i)(B)(2)',
    effective_date: '2016-05-10',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R8',
    name: 'N-400 earliest filing',
    trigger_event: '3-year (marriage) or 5-year residence anniversary (90 days before)',
    period: -90,
    unit: 'days',
    mail_rule: 0,
    citation_text: 'INA 334(a) / 8 CFR 334.2(b)',
    effective_date: '1991-10-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R9',
    name: 'I-751 filing window',
    trigger_event: 'Conditional residence expiry date (within 90 days before expiry)',
    period: 0,
    unit: 'days',
    mail_rule: 0,
    citation_text: 'INA 216(d)(2)(A) / 8 CFR 216.4(a)(1)',
    effective_date: '1988-08-10',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R10',
    name: 'BIA appeal of immigration judge decision',
    trigger_event: 'Immigration judge decision date',
    period: 30,
    unit: 'days',
    mail_rule: 1,
    citation_text: '8 CFR 1003.38(b)',
    effective_date: '2002-08-26',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R11',
    name: 'Motion to reopen before EOIR',
    trigger_event: 'Final administrative order date',
    period: 90,
    unit: 'days',
    mail_rule: 0,
    citation_text: '8 CFR 1003.23(b)(1)',
    effective_date: '1996-07-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R12',
    name: 'Asylum filing one-year deadline',
    trigger_event: 'Last arrival in the United States',
    period: 365,
    unit: 'days',
    mail_rule: 0,
    citation_text: 'INA 208(a)(2)(B) / 8 CFR 208.4(a)(2)',
    effective_date: '1997-04-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R13',
    name: 'H-1B extension earliest filing',
    trigger_event: 'Current H-1B expiry date (6 months before expiry; 6-year max stay tracked)',
    period: -6,
    unit: 'months',
    mail_rule: 0,
    citation_text: '8 CFR 214.2(h)(14) / INA 214(g)(4)',
    effective_date: '1991-10-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  },
  {
    id: 'R14',
    name: 'Unlawful presence bars (flag only)',
    trigger_event: 'Unlawful presence accrual start (180d -> 3yr bar; 1yr+ -> 10yr bar; attorney decides)',
    period: 180,
    unit: 'days',
    mail_rule: 0,
    citation_text: 'INA 212(a)(9)(B) (flag only - attorney decides)',
    effective_date: '1997-04-01',
    last_reviewed_date: '2026-01-15',
    verify_flag: 1
  }
];

module.exports = { RULES };
