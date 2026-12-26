// Knowledge base allowed for AI retrieval:
// 12 checklists, 6 interview question banks, 4 message templates, glossary, form field mappings.

const CHECKLISTS = [
  {
    id: 'CHK-I130',
    case_type: 'Family-Based (I-130/I-485)',
    form_code: 'I-130',
    items: [
      { id: 'REQ-MAR-01', label: 'Certified marriage certificate (with certified English translation if non-English)', doc_type: 'marriage_certificate', required: true },
      { id: 'REQ-ID-01', label: 'Petitioner proof of US citizenship or LPR status (passport/birth cert/green card)', doc_type: 'petitioner_status', required: true },
      { id: 'REQ-ID-02', label: 'Beneficiary valid passport biographic page', doc_type: 'passport', required: true },
      { id: 'REQ-BON-01', label: 'Joint financial/lease evidence of bona fide marriage (2+ items)', doc_type: 'joint_evidence', required: true },
      { id: 'REQ-PHO-01', label: 'Two passport-style photographs (petitioner and beneficiary)', doc_type: 'photo', required: true }
    ]
  },
  {
    id: 'CHK-I485',
    case_type: 'Family-Based (I-130/I-485)',
    form_code: 'I-485',
    items: [
      { id: 'REQ-BIR-01', label: 'Beneficiary birth certificate (with certified English translation if foreign)', doc_type: 'birth_certificate', required: true },
      { id: 'REQ-ENT-01', label: 'Lawful entry proof: I-94 Arrival/Departure record & visa stamp', doc_type: 'i94_record', required: true },
      { id: 'REQ-MED-01', label: 'Form I-693 sealed medical examination (civil surgeon)', doc_type: 'i693_medical', required: true },
      { id: 'REQ-POL-01', label: 'Prior immigration notices / disposition records (if applicable)', doc_type: 'prior_notice', required: false }
    ]
  },
  {
    id: 'CHK-I765',
    case_type: 'Family-Based (I-130/I-485)',
    form_code: 'I-765',
    items: [
      { id: 'REQ-EAD-01', label: 'Copy of prior EAD card (front and back, if renewal)', doc_type: 'ead_card', required: false },
      { id: 'REQ-ID-02', label: 'Beneficiary valid passport biographic page', doc_type: 'passport', required: true },
      { id: 'REQ-ENT-01', label: 'I-94 Arrival/Departure record', doc_type: 'i94_record', required: true }
    ]
  },
  {
    id: 'CHK-I131',
    case_type: 'Family-Based (I-130/I-485)',
    form_code: 'I-131',
    items: [
      { id: 'REQ-ID-02', label: 'Beneficiary valid passport biographic page', doc_type: 'passport', required: true },
      { id: 'REQ-ENT-01', label: 'I-94 Arrival/Departure record', doc_type: 'i94_record', required: true },
      { id: 'REQ-TRV-01', label: 'Advance parole travel explanation / itinerary (if applicable)', doc_type: 'travel_letter', required: false }
    ]
  },
  {
    id: 'CHK-I864',
    case_type: 'Family-Based (I-130/I-485)',
    form_code: 'I-864',
    items: [
      { id: 'REQ-TAX-01', label: 'Sponsor most recent federal tax return transcript (IRS) & W-2s', doc_type: 'tax_return', required: true },
      { id: 'REQ-EMP-01', label: 'Sponsor employment verification letter & 6 months paystubs', doc_type: 'employment_letter', required: true }
    ]
  },
  {
    id: 'CHK-I751',
    case_type: 'I-751 Removal of Conditions',
    form_code: 'I-751',
    items: [
      { id: 'REQ-GC-01', label: 'Copy of 2-year conditional green card (front and back)', doc_type: 'conditional_gc', required: true },
      { id: 'REQ-BON-01', label: 'Joint tax returns, lease/mortgage, bank statements, insurance covering 2 years', doc_type: 'joint_evidence', required: true },
      { id: 'REQ-AFF-01', label: 'Two sworn affidavits from individuals who know the couple', doc_type: 'affidavit', required: true }
    ]
  },
  {
    id: 'CHK-N400',
    case_type: 'N-400 Naturalization',
    form_code: 'N-400',
    items: [
      { id: 'REQ-GC-02', label: 'Copy of permanent resident card (front and back)', doc_type: 'green_card', required: true },
      { id: 'REQ-TAX-02', label: '5-year (or 3-year) IRS tax transcripts showing continuous filing', doc_type: 'tax_return', required: true },
      { id: 'REQ-TRV-02', label: 'Travel history log of all trips outside the US in statutory period', doc_type: 'travel_log', required: true }
    ]
  },
  {
    id: 'CHK-OPT',
    case_type: 'F-1 OPT / STEM OPT',
    form_code: 'I-765',
    items: [
      { id: 'REQ-I20-01', label: 'Form I-20 with DSO OPT/STEM OPT recommendation signature', doc_type: 'i20_form', required: true },
      { id: 'REQ-DIP-01', label: 'Degree diploma or official transcript in STEM-eligible CIP code', doc_type: 'diploma', required: true },
      { id: 'REQ-I983', label: 'Form I-983 Training Plan (required for STEM OPT)', doc_type: 'i983_plan', required: false }
    ]
  },
  {
    id: 'CHK-H1B',
    case_type: 'H-1B Extension',
    form_code: 'I-129',
    items: [
      { id: 'REQ-LCA-01', label: 'Certified Labor Condition Application (ETA-9035)', doc_type: 'lca_certified', required: true },
      { id: 'REQ-H1B-01', label: 'Prior I-797A H-1B approval notices & recent paystubs', doc_type: 'i797_notice', required: true },
      { id: 'REQ-ENT-01', label: 'Most recent I-94 record & passport', doc_type: 'i94_record', required: true }
    ]
  },
  {
    id: 'CHK-I589',
    case_type: 'Asylum (I-589)',
    form_code: 'I-589',
    items: [
      { id: 'REQ-DEC-01', label: 'Applicant personal declaration detailing fear of persecution', doc_type: 'declaration', required: true },
      { id: 'REQ-ID-02', label: 'Passport / national identity document & I-94 (one-year arrival proof)', doc_type: 'passport', required: true },
      { id: 'REQ-COR-01', label: 'Country conditions evidence & corroborating witness letters', doc_type: 'corroboration', required: true }
    ]
  },
  {
    id: 'CHK-EOIR',
    case_type: 'EOIR Appeal / Motion',
    form_code: 'EOIR-26',
    items: [
      { id: 'REQ-IJ-01', label: 'Signed Immigration Judge decision / removal order', doc_type: 'ij_decision', required: true },
      { id: 'REQ-NTA-01', label: 'Notice to Appear (Form I-862) & hearing transcript/record', doc_type: 'nta_notice', required: true },
      { id: 'REQ-G28-01', label: 'Form EOIR-27 / G-28 Notice of Entry of Appearance', doc_type: 'g28_form', required: true }
    ]
  },
  {
    id: 'CHK-G28',
    case_type: 'Attorney Representation',
    form_code: 'G-28',
    items: [
      { id: 'REQ-G28-01', label: 'Signed Form G-28 Notice of Entry of Appearance as Attorney', doc_type: 'g28_form', required: true },
      { id: 'REQ-ENG-01', label: 'Signed client engagement agreement & conflict check clearance', doc_type: 'engagement_agreement', required: true }
    ]
  }
];

const INTERVIEW_BANKS = [
  {
    id: 'INT-FAM',
    case_type: 'Family-Based (I-130/I-485)',
    questions: [
      'How and when did you and your spouse first meet?',
      'Where did you live together immediately after your marriage, and what is your current address?',
      'Who attended your wedding ceremony, and where was it held?',
      'What are your spouse’s current employer, job title, and typical work schedule?',
      'How do you and your spouse split household bills, rent, and groceries?',
      'Have you met each other’s parents or close family members? Describe the last visit.',
      'What side of the bed do each of you sleep on, and who usually wakes up first?',
      'What did you do together last weekend or on your most recent birthday/anniversary?',
      'Have either of you been married previously, and if so, how did that marriage end?',
      'Have you traveled outside the United States since your last entry or filed any prior petitions?'
    ]
  },
  {
    id: 'INT-I751',
    case_type: 'I-751 Removal of Conditions',
    questions: [
      'How has your living situation or residence changed since receiving conditional residence?',
      'Which joint bank accounts, leases, or tax returns have you filed together over the past two years?',
      'Who handles your household utilities and health insurance coverage?',
      'Describe any major family events or trips you took together during the past two years.',
      'Are there any periods when you lived apart for work or family reasons? Explain why.'
    ]
  },
  {
    id: 'INT-N400',
    case_type: 'N-400 Naturalization',
    questions: [
      'How many total days have you spent outside the United States in the past 5 years (or 3 years)?',
      'Have you filed federal and state income tax returns every year as a permanent resident?',
      'Have you ever been cited, arrested, or detained by any law enforcement officer anywhere?',
      'What is the supreme law of the land, and how many amendments does the US Constitution have?',
      'Are you willing to take the full Oath of Allegiance to the United States?'
    ]
  },
  {
    id: 'INT-OPT',
    case_type: 'F-1 OPT / STEM OPT',
    questions: [
      'How does your current job role directly relate to your major field of study?',
      'Who is your direct supervisor, and how are your training goals evaluated under Form I-983?',
      'Have you accrued any days of unemployment since your OPT start date?',
      'Have you reported all address and employer changes to your DSO within 10 days?'
    ]
  },
  {
    id: 'INT-H1B',
    case_type: 'H-1B Extension',
    questions: [
      'What are your primary day-to-day specialty occupation duties at your worksite?',
      'Are you working at the exact worksite address listed on your certified LCA?',
      'How much time have you spent outside the United States that may be eligible for H-1B recapture?'
    ]
  },
  {
    id: 'INT-I589',
    case_type: 'Asylum (I-589)',
    questions: [
      'What exact date did you last arrive in the United States, and how did you enter?',
      'What specific harm or threats did you experience in your home country, and by whom?',
      'Why do you believe the government in your home country cannot or will not protect you?',
      'Have you lived safely in any other country before coming to the United States?'
    ]
  }
];

const MESSAGE_TEMPLATES = [
  {
    id: 'TPL-EN',
    language: 'English',
    code: 'en',
    template: 'Hello {{client_name}}, here is an update on your {{case_type}} case ({{case_id}}). Current status: {{status}}. Next step: {{next_step}}. Please upload any missing papers in your portal or contact our office with questions.'
  },
  {
    id: 'TPL-BN',
    language: 'Bangla',
    code: 'bn',
    template: 'হ্যালো {{client_name}}, আপনার {{case_type}} মামলার ({{case_id}}) একটি আপডেট। বর্তমান অবস্থা: {{status}}। পরবর্তী ধাপ: {{next_step}}। অনুগ্রহ করে পোর্টালে বাকি কাগজপত্র আপলোড করুন বা আমাদের অফিসে যোগাযোগ করুন।'
  },
  {
    id: 'TPL-ES',
    language: 'Spanish',
    code: 'es',
    template: 'Hola {{client_name}}, aquí tiene una actualización sobre su caso de {{case_type}} ({{case_id}}). Estado actual: {{status}}. Próximo paso: {{next_step}}. Por favor suba los documentos pendientes en su portal o llame a nuestra oficina.'
  },
  {
    id: 'TPL-ZH',
    language: 'Simplified Chinese',
    code: 'zh',
    template: '您好 {{client_name}}，这是您 {{case_type}} 案件 ({{case_id}}) 的最新进展。当前状态：{{status}}。下一步：{{next_step}}。请在门户网站上传缺少的文件，如有问题请联系我们的办公室。'
  }
];

const GLOSSARY = [
  { term: 'A-Number', definition: 'Alien Registration Number assigned by DHS/USCIS (synthetic demo format: A-SYNTH-0001).' },
  { term: 'Receipt Number', definition: 'Unique USCIS tracking number on Form I-797C (synthetic demo prefix: SYN-).' },
  { term: 'RFE', definition: 'Request for Evidence; USCIS asks for additional documents within a strict deadline (max 84 days under 8 CFR 103.2(b)(8)(iv)).' },
  { term: 'NOID', definition: 'Notice of Intent to Deny; typically 30 days to respond.' },
  { term: 'NTA', definition: 'Notice to Appear (Form I-862); charging document initiating removal proceedings before EOIR.' },
  { term: 'EOIR', definition: 'Executive Office for Immigration Review (Immigration Court & Board of Immigration Appeals).' },
  { term: 'G-28', definition: 'Notice of Entry of Appearance as Attorney or Accredited Representative.' },
  { term: 'Priority Date', definition: 'Date an immigrant petition was properly filed, establishing place in the visa queue.' },
  { term: 'I-94 Expiry', definition: 'Authorized period of stay end date recorded on CBP Form I-94.' },
  { term: 'Conditional Residence', definition: '2-year green card status granted when marriage is under 2 years old at approval; requires Form I-751.' }
];

const FORM_FIELD_MAPS = {
  'I-765': [
    { form_field: 'Part 1.1.a - Reason for Applying', source_field: 'case.ead_reason', default_val: 'Initial permission to accept employment (c)(9)' },
    { form_field: 'Part 2.1.a - Family Name (Last Name)', source_field: 'client.last_name' },
    { form_field: 'Part 2.1.b - Given Name (First Name)', source_field: 'client.first_name' },
    { form_field: 'Part 2.8 - Alien Registration Number (A-Number)', source_field: 'client.a_number' },
    { form_field: 'Part 2.12 - Date of Birth', source_field: 'client.dob' },
    { form_field: 'Part 2.18 - Country of Citizenship / Origin', source_field: 'client.country_of_origin' },
    { form_field: 'Part 2.21.a - Form I-94 Arrival-Departure Number', source_field: 'client.i94_number' },
    { form_field: 'Part 2.24 - Current Immigration Status', source_field: 'client.current_status' },
    { form_field: 'Part 2.27 - Eligibility Category', source_field: 'case.eligibility_category' },
    { form_field: 'Part 3 - Attorney Narrative / Special Circumstances (AI Suggestion)', source_field: 'ai_narrative', is_ai_narrative: true }
  ],
  'I-130': [
    { form_field: 'Part 1 - Relationship (Spouse)', source_field: 'case.relationship' },
    { form_field: 'Part 4.1 - Beneficiary A-Number', source_field: 'client.a_number' },
    { form_field: 'Part 4.4.a - Beneficiary Full Name', source_field: 'client.name' },
    { form_field: 'Part 4.10 - Country of Birth', source_field: 'client.country_of_origin' },
    { form_field: 'Part 4.46.a - I-94 Number', source_field: 'client.i94_number' }
  ],
  'I-485': [
    { form_field: 'Part 1.1 - Family Name', source_field: 'client.last_name' },
    { form_field: 'Part 1.2 - Given Name', source_field: 'client.first_name' },
    { form_field: 'Part 1.7 - A-Number', source_field: 'client.a_number' },
    { form_field: 'Part 1.22.a - I-94 Number', source_field: 'client.i94_number' },
    { form_field: 'Part 2.1 - Underlying Petition Receipt Number', source_field: 'case.receipt_number' }
  ]
};

module.exports = {
  CHECKLISTS,
  INTERVIEW_BANKS,
  MESSAGE_TEMPLATES,
  GLOSSARY,
  FORM_FIELD_MAPS
};
