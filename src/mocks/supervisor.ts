import { http, HttpResponse } from 'msw';
import type {
  ApplicationInput,
  BoardItem,
  BotProblem,
  CaseActivity,
  CaseApplication,
  CaseApplications,
  CaseData,
  CaseDocument,
  CaseDocuments,
  CaseRow,
  ServiceKind,
  ServiceKindsData,
  StageBody,
  KindStarter,
  TeamData,
  ContractScope,
  PersonCasesData,
  CaseService,
  CaseStage,
  CaseWriting,
  Credential,
  Inbox,
  ImportPreview,
  ImportRow,
  InboxItem,
  NewDocument,
  ProfessorEmailRow,
  ReportsData,
  Scope,
  ServiceCandidate,
  ServiceVisaResult,
  StageFilter,
  TodayData,
  UnassignedServices,
  WaitingCase,
  WritingState,
  BotSettings,
  BotSettingsChange,
  BotStopReason,
  UniAssistAccount,
} from '@/features/supervisor/api';
import type { TeamReportData } from '@/features/supervisor/api/teamReport';
import type { Degree } from '@/lib/applicant/approval';
import { APPLICATION_RESULTS, type ApplicationResult } from '@/lib/applications';
import { dueAtOf, type NewTask } from '@/lib/tasks/api';
import type { MessagePage, TicketMessage, TicketsOverview } from '@/lib/tickets/api';
import { faceOf, putFace } from './face';
import { mockBotRules } from './mail';
import { addToNotebook, changeInNotebook, importOldNotes, notebookOf } from './notebook';
import { ADMISSION_STAGES, VISA_STAGES } from './applicant';
import { forbidden, notFound, pageOf, storage } from './session';

/**
 * Fake supervisor API (docs/backend-changes.md SV1–SV14) for Maryam (09120000001), supervisor of
 * a dozen cases. Changes (stage, documents, applications, bot, messages) stay until the page reloads.
 */

export const SUPERVISOR = 2;
export const SUPERVISOR_NAME = 'مریم کاظمی';
const COLLEAGUE = 'علی رضایی';

const API = '/api/supervisor/v1';
const CASES_PAGE = 10;
const EMAILS_PAGE = 8;
const ACTIVITY_PAGE = 10;
const MESSAGES_PAGE = 20;
const INBOX_PAGE = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
/** A day `n` days from today, at noon (deadlines are dates). */
const inDays = (n: number) => {
  const date = new Date();
  date.setDate(date.getDate() + n);
  date.setHours(12, 0, 0, 0);
  return date.toISOString();
};

let nextId = 90_000;
const newId = () => nextId++;

interface MockCase {
  data: CaseData;
  cv: WritingState | null;
  sop: WritingState | null;
  todo: { text: string; urgent: boolean } | null;
  last_activity: string;
  applications: CaseApplication[];
  applies_total: number;
  documents: CaseDocument[];
  writing: CaseWriting[] | null;
  interests: string[];
  credentials: Credential[];
  emails: ProfessorEmailRow[];
  bot_today: number;
  account: string | null;
  history: CaseActivity[];
  messages: TicketMessage[];
  unread: number;
  services: CaseService[];
  /** The case's one uni-assist login (lang apply/uni_assist.py). */
  uni_assist: UniAssistAccount;
}

/** Germany's name as Django shows it (uni-assist is for German universities only). */
const GERMANY = 'آلمان';

/** A row as Django sends it: `germany` and `uni_assist` from the stored application. */
const applicationRow = (app: CaseApplication): CaseApplication => ({
  ...app,
  uni_assist: app.uni_assist ?? false,
  germany: app.country === GERMANY,
});

// ── Seed data ────────────────────────────────────────────────────────────────────────────────

type AppSeed = [
  university: string,
  program: string,
  deadlineDays: number | null,
  fee: [number, string] | null,
  payment: CaseApplication['payment'],
  result: CaseApplication['result'],
  approval: CaseApplication['approval'],
  note?: string,
];

const DOCUMENTS = [
  'پاسپورت',
  'ریزنمرات کارشناسی',
  'دانشنامه‌ی کارشناسی',
  'مدرک زبان (IELTS)',
  'توصیه‌نامه‌ی اول',
  'توصیه‌نامه‌ی دوم',
  'ترجمه‌ی رسمی ریزنمرات',
  'عکس پرسنلی',
  'گواهی اشتغال به کار',
  'ترجمه‌ی رسمی دانشنامه',
  'نمونه‌ی مقاله',
];

const PROFESSORS = [
  ['Prof. Anna Keller', 'University of Toronto'],
  ['Dr. Liam Chen', 'University of British Columbia'],
  ['Prof. Sofia Rossi', 'McGill University'],
  ['Dr. Jonas Weber', 'TU Munich'],
  ['Prof. Emily Clarke', 'University of Waterloo'],
  ['Dr. Hannah Schmidt', 'RWTH Aachen'],
  ['Prof. Omar Haddad', 'University of Alberta'],
  ['Dr. Mei Tanaka', 'Simon Fraser University'],
  ['Prof. Lukas Braun', 'KIT'],
  ['Dr. Clara Martin', 'University of Ottawa'],
] as const;
const EMAIL_STATUSES: ProfessorEmailRow['status'][] = [
  'sent',
  'reminded',
  'sent',
  'replied',
  'sent',
  'bounced',
];

interface CaseSeed {
  id: number;
  name: string;
  degree: Degree;
  countries: string[];
  stage: CaseStage;
  contract: string;
  cv: WritingState | null;
  sop: WritingState | null;
  bot: boolean;
  problems?: BotProblem[];
  docs: [uploaded: number, required: number];
  /** Index (within the uploaded ones) of a document waiting for review. */
  review?: number;
  last: number;
  todo?: { text: string; urgent: boolean };
  apps: AppSeed[];
  emails: [sent: number, queued: number];
  interests: string[];
  unread?: number;
  thread?: [
    from: 'applicant' | 'me' | 'colleague',
    agoMs: number,
    text: string,
    urgent?: boolean,
  ][];
}

const SEEDS: CaseSeed[] = [
  {
    id: 1240,
    name: 'سارا محمدی',
    degree: 2,
    countries: ['کانادا', 'آلمان'],
    stage: 'applying',
    contract: 'اپلای کامل',
    cv: 'final',
    sop: 'final',
    bot: true,
    docs: [8, 10],
    review: 5,
    last: 2 * HOUR,
    todo: { text: 'پیگیری تأیید ۲ اپلای از متقاضی', urgent: false },
    apps: [
      [
        'University of Toronto',
        'MSc Computer Science',
        18,
        [125, 'CAD'],
        'pending',
        'completed',
        'approved',
        'نیاز به ارسال توصیه‌نامه‌ی دوم تا ۲۵ آبان.',
      ],
      ['UBC', 'MDS Data Science', 14, [168, 'CAD'], 'paid', 'submitted', 'approved'],
      ['TU Munich', 'MSc Informatics', -40, null, null, 'accepted', 'approved'],
      ['RWTH Aachen', 'MSc Software Systems', -38, null, null, 'accepted', 'approved'],
      [
        'McGill University',
        'MSc Computer Science',
        32,
        [132, 'CAD'],
        'pending',
        'completed',
        'pending',
      ],
      [
        'University of Waterloo',
        'MMath Data Science',
        48,
        [125, 'CAD'],
        'pending',
        'completed',
        'pending',
      ],
      ['KIT', 'MSc Computer Science', -55, null, null, 'rejected', 'approved'],
      ['TU Berlin', 'MSc Computer Engineering', -20, [75, 'EUR'], 'paid', 'submitted', 'approved'],
    ],
    emails: [240, 70],
    interests: ['Machine Learning', 'Computer Vision', 'Robotics'],
    unread: 1,
    thread: [
      ['applicant', 3 * DAY, 'سلام، برای McGill باید ریزنمرات را دوباره ترجمه کنم؟'],
      [
        'colleague',
        3 * DAY - 2 * HOUR,
        'سلام سارا جان، نه؛ همان ترجمه‌ی قبلی کافی است. فقط نسخه‌ی اسکن رنگی را آپلود کنید.',
      ],
      [
        'me',
        DAY,
        'دو اپلای McGill و Waterloo آماده است. لطفاً در پنل تأییدشان کنید تا ارسال کنیم.',
      ],
      [
        'applicant',
        3 * HOUR,
        'ممنون. Waterloo را تأیید می‌کنم ولی درباره‌ی McGill یک سؤال دارم: هزینه‌ی فی را خودم بپردازم؟',
      ],
    ],
  },
  {
    id: 1238,
    name: 'امیرحسین رضایی',
    degree: 3,
    countries: ['آمریکا'],
    stage: 'documents',
    contract: 'اپلای + ویزا',
    cv: 'writing',
    sop: 'waiting_info',
    bot: false,
    problems: [{ kind: 'no_cv' }, { kind: 'no_interests' }],
    docs: [4, 11],
    review: 3,
    last: DAY,
    todo: { text: 'مدرک زبان را بررسی کنید', urgent: false },
    apps: [
      [
        'University of Michigan',
        'PhD Mechanical Engineering',
        41,
        [90, 'USD'],
        'pending',
        'pending',
        'approved',
      ],
      [
        'Purdue University',
        'PhD Mechanical Engineering',
        60,
        [75, 'USD'],
        'pending',
        'pending',
        'approved',
      ],
    ],
    emails: [0, 0],
    interests: [],
  },
  {
    id: 1231,
    name: 'نگار احمدی',
    degree: 2,
    countries: ['ایتالیا'],
    stage: 'writing',
    contract: 'اپلای کامل',
    cv: 'final',
    sop: 'writing',
    bot: false,
    problems: [{ kind: 'few_texts', have: 3, need: 5 }],
    docs: [9, 9],
    last: DAY + 4 * HOUR,
    todo: { text: 'نسخه‌ی دوم SOP را بررسی کنید', urgent: false },
    apps: [
      [
        'Politecnico di Milano',
        'MSc Architecture',
        70,
        [30, 'EUR'],
        'pending',
        'pending',
        'approved',
      ],
      ['Sapienza University of Rome', 'MSc Architecture', 85, null, null, 'pending', 'approved'],
    ],
    emails: [0, 0],
    interests: ['Sustainable Architecture', 'Urban Design'],
  },
  {
    id: 1227,
    name: 'محمد کریمی',
    degree: 3,
    countries: ['کانادا'],
    stage: 'applying',
    contract: 'سلف اپلای',
    cv: 'final',
    sop: 'final',
    bot: false,
    problems: [{ kind: 'few_texts', have: 3, need: 5 }],
    docs: [10, 10],
    last: 3 * DAY,
    todo: { text: '۲ متن ایمیل اضافه کنید تا ربات راه بیفتد', urgent: false },
    apps: [
      [
        'University of Alberta',
        'PhD Electrical Engineering',
        24,
        [100, 'CAD'],
        'paid',
        'completed',
        'approved',
      ],
      [
        'University of Calgary',
        'PhD Electrical Engineering',
        38,
        [145, 'CAD'],
        'pending',
        'pending',
        'approved',
      ],
    ],
    emails: [120, 0],
    interests: ['Power Electronics', 'Renewable Energy'],
  },
  {
    id: 1224,
    name: 'زهرا موسوی',
    degree: 2,
    countries: ['سوئد', 'آلمان'],
    stage: 'visa',
    contract: 'اپلای + ویزا',
    cv: 'final',
    sop: 'final',
    bot: false,
    docs: [10, 10],
    last: 4 * DAY,
    todo: { text: 'نتیجه‌ی وقت سفارت را ثبت کنید', urgent: false },
    apps: [
      [
        'Uppsala University',
        'MSc Bioinformatics',
        -60,
        [900, 'SEK'],
        'paid',
        'accepted',
        'approved',
      ],
      [
        'Heidelberg University',
        'MSc Molecular Biosciences',
        -50,
        null,
        null,
        'rejected',
        'approved',
      ],
    ],
    emails: [180, 0],
    interests: ['Bioinformatics', 'Genomics'],
  },
  {
    id: 1219,
    name: 'علی نوری',
    degree: 1,
    countries: ['آلمان'],
    stage: 'documents',
    contract: 'اپلای کامل',
    cv: 'waiting_info',
    sop: 'waiting_info',
    bot: false,
    problems: [{ kind: 'no_account' }],
    docs: [2, 8],
    last: 7 * DAY,
    todo: { text: 'به تیکت ۳ روز پیش پاسخ دهید', urgent: true },
    apps: [['TU Dresden', 'BSc Computer Science', 55, null, null, null, 'pending']],
    emails: [0, 0],
    interests: [],
    unread: 2,
    thread: [
      ['me', 6 * DAY, 'سلام علی، لطفاً ریزنمرات و دانشنامه را تا آخر هفته آپلود کنید.'],
      [
        'applicant',
        3 * DAY,
        'سلام. دانشنامه را هنوز از دانشگاه نگرفته‌ام. گواهی موقت کافی است؟',
        true,
      ],
      ['applicant', DAY, 'ببخشید، جواب سؤالم را ندادید. ددلاین درسدن نزدیک است.'],
    ],
  },
  {
    id: 1215,
    name: 'مهسا جعفری',
    degree: 3,
    countries: ['آمریکا'],
    stage: 'applying',
    contract: 'اپلای کامل',
    cv: 'final',
    sop: 'final',
    bot: true,
    docs: [11, 11],
    last: 6 * DAY,
    todo: { text: 'فی Stanford را پرداخت کنید', urgent: true },
    apps: [
      [
        'Stanford University',
        'PhD Computer Science',
        5,
        [125, 'USD'],
        'pending',
        'completed',
        'approved',
      ],
      ['University of Michigan', 'PhD EECS', 6, [90, 'USD'], 'paid', 'completed', 'approved'],
      [
        'Carnegie Mellon University',
        'PhD Robotics',
        20,
        [100, 'USD'],
        'paid',
        'pending',
        'approved',
      ],
    ],
    emails: [210, 40],
    interests: ['Reinforcement Learning', 'Robotics'],
  },
  {
    id: 1210,
    name: 'رضا حسینی',
    degree: 2,
    countries: ['فرانسه'],
    stage: 'on_hold',
    contract: 'سلف اپلای',
    cv: null,
    sop: null,
    bot: false,
    docs: [5, 9],
    last: 21 * DAY,
    apps: [],
    emails: [0, 0],
    interests: ['Finance'],
  },
  {
    id: 1206,
    name: 'فاطمه صادقی',
    degree: 2,
    countries: ['کانادا', 'سوئیس'],
    stage: 'applying',
    contract: 'اپلای کامل',
    cv: 'final',
    sop: 'final',
    bot: true,
    docs: [9, 10],
    last: 22 * DAY,
    apps: [
      ['ETH Zürich', 'MSc Data Science', 9, [150, 'CHF'], 'paid', 'completed', 'pending'],
      [
        'University of Ottawa',
        'MSc Computer Science',
        45,
        [110, 'CAD'],
        'pending',
        'pending',
        'approved',
      ],
    ],
    emails: [160, 90],
    interests: ['Data Science', 'Statistics'],
  },
  {
    id: 1201,
    name: 'حسین طاهری',
    degree: 3,
    countries: ['انگلستان'],
    stage: 'writing',
    contract: 'اپلای + ویزا',
    cv: 'writing',
    sop: 'writing',
    bot: false,
    docs: [7, 10],
    last: 30 * DAY,
    apps: [
      ['University of Edinburgh', 'PhD Informatics', 11, null, 'waived', 'pending', 'approved'],
    ],
    emails: [0, 0],
    interests: ['Natural Language Processing'],
  },
  {
    id: 1198,
    name: 'لیلا امینی',
    degree: 2,
    countries: ['هلند'],
    stage: 'documents',
    contract: 'اپلای کامل',
    cv: 'waiting_info',
    sop: 'waiting_info',
    bot: false,
    docs: [1, 9],
    last: 33 * DAY,
    apps: [],
    emails: [0, 0],
    interests: [],
  },
  {
    id: 1192,
    name: 'پرهام شریفی',
    degree: 2,
    countries: ['آلمان'],
    stage: 'closed',
    contract: 'اپلای کامل',
    cv: 'final',
    sop: 'final',
    bot: false,
    docs: [10, 10],
    last: 60 * DAY,
    apps: [
      ['University of Stuttgart', 'MSc Computer Science', -150, null, null, 'accepted', 'approved'],
    ],
    emails: [300, 0],
    interests: ['Embedded Systems'],
  },
];

const WRITERS = ['الهام رضوی', 'کاوه نادری'];
const toStep = (state: WritingState): CaseWriting['step'] =>
  state === 'final' ? 'ready' : state === 'writing' ? 'writing' : 'form';

function buildCase(seed: CaseSeed): MockCase {
  const applications: CaseApplication[] = seed.apps.map(
    ([university, program, deadline, fee, payment, result, approval, note], index) => ({
      id: newId(),
      // Django's `country` (SVC9): the contract's countries in turn.
      country: seed.countries.length
        ? (seed.countries[index % seed.countries.length] ?? null)
        : null,
      university,
      program,
      degree: seed.degree,
      deadline: deadline === null ? null : inDays(deadline),
      fee: fee ? { amount: fee[0], currency: fee[1] } : null,
      payment,
      result,
      approval,
      note: note ?? null,
      uni_assist: false,
    }),
  );
  const [uploaded, required] = seed.docs;
  const documents: CaseDocument[] = DOCUMENTS.slice(0, required).map((name, index) => {
    const has = index < uploaded;
    const inReview = has && index === seed.review;
    return {
      id: seed.id * 100 + index,
      name,
      deadline: has ? null : inDays(10 + index),
      state: has ? (inReview ? 'review' : 'approved') : 'missing',
      file: has
        ? {
            name: `${name}.pdf`,
            url: '/static/mock/document.pdf',
            ext: 'PDF',
            uploaded_at: ago((inReview ? 1 : 20 + index) * DAY),
          }
        : null,
      note: null,
    };
  });
  const writing: CaseWriting[] | null =
    seed.cv === null && seed.sop === null
      ? null
      : (
          [
            ['sop', seed.sop],
            ['cv', seed.cv],
          ] as const
        ).flatMap(([type, state], index) =>
          state === null
            ? []
            : [
                {
                  type,
                  step: toStep(state),
                  writer: state === 'waiting_info' ? null : (WRITERS[index] ?? null),
                  delivered_at: state === 'final' ? ago((30 + index) * DAY) : null,
                  file_url: state === 'final' ? '/static/mock/writing.pdf' : null,
                },
              ],
        );
  const [sent, queued] = seed.emails;
  const emails: ProfessorEmailRow[] = Array.from({ length: sent + queued }, (_, index) => {
    const professor = PROFESSORS[index % PROFESSORS.length] ?? PROFESSORS[0];
    const isQueued = index >= sent;
    return {
      id: seed.id * 1000 + index,
      professor: professor[0],
      university: professor[1],
      sent_at: isQueued ? null : ago((index % 40) * DAY + HOUR),
      status: isQueued ? 'queued' : (EMAIL_STATUSES[index % EMAIL_STATUSES.length] ?? 'sent'),
    };
  });
  const problems = seed.problems ?? [];
  const noAccount = problems.some((problem) => problem.kind === 'no_account');
  const account = noAccount
    ? null
    : `${seed.name === 'سارا محمدی' ? 'sara.m' : `case${String(seed.id)}`}.apply@gmail.com`;
  const credentials: Credential[] = account
    ? [
        { label: 'ایمیل', value: account, secret: false },
        { label: 'رمز عبور', value: `Sc0rize-${String(seed.id)}!`, secret: true },
        { label: 'شماره‌ی ریکاوری', value: '09123456789', secret: false },
      ]
    : [];

  const history: CaseActivity[] = [
    ...(seed.id === 1240
      ? [
          { text: `${COLLEAGUE} نتیجه‌ی TU Munich را «پذیرش» ثبت کرد`, at: 2 * HOUR },
          { text: 'متقاضی اپلای UBC را تأیید کرد', at: DAY },
          { text: 'متقاضی «مدرک زبان» را آپلود کرد', at: 2 * DAY },
          { text: `${SUPERVISOR_NAME} وضعیت پرونده را به «در حال اپلای» تغییر داد`, at: 5 * DAY },
        ]
      : [{ text: `${SUPERVISOR_NAME} پرونده را بررسی کرد`, at: seed.last }]),
    ...Array.from({ length: seed.id === 1240 ? 14 : 3 }, (_, index) => ({
      text: `ربات ${String(10 + index)} ایمیل برای استادها فرستاد`,
      at: (7 + index * 2) * DAY,
    })),
  ].map((item, index) => ({ id: seed.id * 10_000 + index, text: item.text, at: ago(item.at) }));

  const messages: TicketMessage[] = (seed.thread ?? []).map(([from, when, text, urgent]) => ({
    id: newId(),
    mine: from === 'me',
    author: from === 'applicant' ? seed.name : from === 'me' ? SUPERVISOR_NAME : COLLEAGUE,
    role: from === 'applicant' ? null : 'supervisor',
    sent_at: ago(when),
    text,
    priority: urgent ? 3 : 1,
    attachment: null,
    seen: from !== 'applicant',
    rating: from === 'colleague' ? 5 : null,
    auto: false,
  }));

  const data: CaseData = {
    id: seed.id,
    user: seed.id + 50_000,
    name: seed.name,
    file_number: seed.id,
    stage: seed.stage,
    phone: '09123456789',
    email: seed.id === 1240 ? 'sara.mohammadi@gmail.com' : `applicant${String(seed.id)}@gmail.com`,
    supervisors: [SUPERVISOR_NAME, COLLEAGUE],
    consultant: 'نیما احمدی',
    contract: {
      kind: seed.contract,
      degree: seed.degree,
      countries: seed.countries,
      started_at: ago(241 * DAY),
      ends_at: later(124 * DAY),
      total: { amount: 2400, currency: 'EUR' },
      files: [
        { name: 'قرارداد.pdf', url: '/static/mock/contract.pdf' },
        { name: 'شرایط متقاضی.pdf', url: '/static/mock/terms.pdf' },
      ],
    },
    bot: { active: seed.bot, problems },
    progress: {
      suggested: 0,
      applied: 0,
      accepted: 0,
      emails_sent: sent,
      emails_total: sent + queued,
    },
    installments: [
      {
        id: seed.id * 10 + 1,
        number: 1,
        amount: { amount: 800, currency: 'EUR' },
        due_date: ago(241 * DAY),
        condition: null,
        status: 'paid',
      },
      {
        id: seed.id * 10 + 2,
        number: 2,
        amount: { amount: 800, currency: 'EUR' },
        due_date: ago(120 * DAY),
        condition: null,
        status: seed.id === 1210 ? 'overdue' : 'paid',
      },
      {
        id: seed.id * 10 + 3,
        number: 3,
        amount: { amount: 800, currency: 'EUR' },
        due_date: null,
        condition: 'پس از پذیرش',
        status: seed.stage === 'admitted' || seed.stage === 'visa' ? 'due' : 'upcoming',
      },
    ],
    tasks:
      seed.id === 1240
        ? [
            { id: 601, text: 'بررسی SOP نسخه‌ی دوم', due_at: ago(2 * HOUR) },
            { id: 602, text: 'تماس برای مدرک زبان', due_at: later(3 * DAY) },
            { id: 603, text: 'پرداخت فی دانشگاه تورنتو', due_at: later(8 * DAY) },
          ]
        : [],
    activity: [],
    unread: seed.unread ?? 0,
    documents_waiting: 0,
    applications: 0,
    notes: {
      supervisor:
        seed.id === 1240 ? 'ترجیح متقاضی ایتالیاست؛ برای بورسیه‌ی استانی آماده باشیم.' : '',
      manager: '',
      // The mock supervisor isn't a manager: they read the manager's note but can't change it.
      manager_editable: false,
    },
  };

  return {
    data,
    cv: seed.cv,
    sop: seed.sop,
    todo: seed.todo ?? null,
    last_activity: ago(seed.last),
    applications,
    applies_total: 15,
    documents,
    writing,
    interests: seed.interests,
    credentials,
    emails,
    bot_today: seed.bot ? 12 : 0,
    account,
    history,
    messages,
    unread: seed.unread ?? 0,
    services: servicesOf(seed),
    uni_assist: { username: '', password: '', url: '' },
  };
}

/** Staff who may own a service (Django: the kind's team and the executive team). */
export const SERVICE_STAFF: ServiceCandidate[] = [
  { id: 7, name: 'مریم کاظمی', services: 18, team: 'executive', countries: ['کانادا', 'آلمان'] },
  { id: 11, name: 'علی نوری', services: 12, team: 'executive', countries: ['ایتالیا'] },
  { id: 21, name: 'نگار صادقی', services: 6, team: 'visa', countries: ['کانادا', 'آلمان'] },
  { id: 31, name: 'امید جعفری', services: 4, team: 'search', countries: [] },
];
/** Each person's capacity and domains (lang: `SupportStaff.service_capacity`, `SupervisorScope`). */
export const STAFF_CAPACITY: Record<number, number | null> = { 7: 20, 11: 24, 21: 22 };
export const STAFF_SCOPES: Record<number, ContractScope[]> = {
  7: [{ kind: 'admission', kind_name: 'پذیرش', country: 'کانادا', leads: false }],
  21: [{ kind: 'visa', kind_name: 'ویزا', country: null, leads: true }],
  31: [{ kind: 'search', kind_name: 'سرچ', country: null, leads: false }],
};
const SERVICE_KINDS = { admission: 'پذیرش', visa: 'ویزا' } as const;

/** One admission service per country; the first case also bought the visa (its owner not chosen yet). */
function servicesOf(seed: CaseSeed): CaseService[] {
  const owner = { id: 7, name: 'مریم کاظمی' };
  const kinds = seed.id === 1240 ? (['admission', 'visa'] as const) : (['admission'] as const);
  return kinds.flatMap((kind) =>
    seed.countries.map((country, index) => ({
      id: seed.id * 100 + (kind === 'visa' ? 50 : 0) + index,
      kind,
      name: SERVICE_KINDS[kind],
      country,
      status: 'open' as const,
      owner: kind === 'visa' ? null : owner,
      stage:
        kind === 'visa'
          ? (VISA_STAGES[0] ?? null)
          : (ADMISSION_STAGES.find((stage) => stage.key === admissionStageOf(seed.stage)) ?? null),
    })),
  );
}

const SCOPE_PEOPLE = [
  { id: 7, name: 'مریم کاظمی', team: 'executive', countries: ['کانادا', 'آلمان'] },
  { id: 11, name: 'علی نوری', team: 'executive', countries: ['ایتالیا'] },
  { id: 21, name: 'نگار صادقی', team: 'visa', countries: [] },
];
const SCOPE_COUNTRIES = [
  { id: 1, name: 'آلمان' },
  { id: 2, name: 'ایتالیا' },
  { id: 3, name: 'کانادا' },
];
const SCOPE_KIND_NAMES: Record<string, string> = {
  admission: 'پذیرش',
  visa: 'ویزا',
  search: 'سرچ',
};
let mockScopes: Scope[] = [];

/** Django's `domains()`: open services per kind and country, and how many nobody owns. */
function scopeDomains() {
  const all = casesOrError();
  const cells = new Map<
    string,
    { kind: string; country: number | null; open: number; unowned: number }
  >();
  if (all instanceof Response) return [];
  for (const item of all.values())
    for (const service of item.services) {
      if (service.status === 'closed') continue;
      const country = SCOPE_COUNTRIES.find((entry) => entry.name === service.country)?.id ?? null;
      const key = `${service.kind}:${String(country)}`;
      const cell = cells.get(key) ?? { kind: service.kind, country, open: 0, unowned: 0 };
      cell.open += 1;
      if (!service.owner) cell.unowned += 1;
      cells.set(key, cell);
    }
  return [...cells.values()];
}
/** Each visa service's results (Django's VisaResult rows of its case and country). */
const visaResults = new Map<number, ServiceVisaResult[]>();
function visaResultsOf(service: number) {
  let results = visaResults.get(service);
  if (!results) {
    results = [
      {
        id: service * 10,
        title: 'ویزای تحصیلی',
        status: 'getting_appointment',
        embassy: 'امارات',
        embassy_id: 4,
        appointment_at: null,
        resolved_at: null,
        note: null,
        proof: null,
      },
    ];
    visaResults.set(service, results);
  }
  return results;
}

/** Django: an admission service reads its stage from the case's (client_services/stages.py). */
function admissionStageOf(stage: CaseStage) {
  if (stage === 'admitted' || stage === 'visa') return 'admitted';
  return stage === 'on_hold' || stage === 'closed' ? 'documents' : stage;
}

/** Started cases with their services, for the contracts page (src/mocks/contracts.ts). */
export function startedCases() {
  const all = casesOrError();
  if (all instanceof Response) return all;
  return [...all.values()]
    .filter((item) => item.data.stage !== 'closed')
    .map((item) => ({ data: item.data, services: item.services }));
}

/** A service changed hands on the contracts page: the case's history says so, as on the case page. */
export function recordOwner(caseId: number, text: string) {
  const item = cases?.get(caseId);
  if (item) record(item, text);
}

/** Open services nobody owns, as the new-cases page lists them (called by the handoff mock). */
export function unassignedServices(): UnassignedServices {
  const all = casesOrError();
  const results =
    all instanceof Response
      ? []
      : [...all.values()].flatMap((item) =>
          item.services
            .filter((service) => service.status === 'open' && !service.owner)
            .map((service) => ({ ...service, case: item.data.id, case_name: item.data.name })),
        );
  return { count: results.length, results };
}

// ── State ────────────────────────────────────────────────────────────────────────────────────

let cases: Map<number, MockCase> | null = null;
/** Each service's own conversation (SVC3), by service id. */
const serviceMessages = new Map<number, TicketMessage[]>();
let mockKinds: ServiceKind[] | null = null;
/** Cases a manager moved to someone else (POST manager/move/). */
const movedTo = new Map<number, { id: number; name: string }>();

function casesOrError(): Map<number, MockCase> | Response {
  if (storage.get() !== SUPERVISOR) return forbidden();
  cases ??= new Map(SEEDS.map((seed) => [seed.id, buildCase(seed)]));
  return cases;
}

const APPLIED = new Set(['submitted', 'accepted', 'rejected']);

/** The case as the API sends it, with its counts worked out from the rows. */
function caseData(item: MockCase): CaseData {
  return {
    ...item.data,
    progress: {
      ...item.data.progress,
      suggested: item.applications.length,
      applied: item.applications.filter((app) => app.result && APPLIED.has(app.result)).length,
      accepted: item.applications.filter((app) => app.result === 'accepted').length,
      emails_sent: item.emails.filter((email) => email.sent_at).length,
      emails_total: item.emails.length,
    },
    activity: item.history.slice(0, 4),
    unread: item.unread,
    documents_waiting: item.documents.filter((doc) => doc.state === 'review').length,
    applications: item.applications.length,
    face: faceOf(item.data.user),
    services: item.services,
  };
}

export function mockCase(id: number): CaseData | null {
  const records = casesOrError();
  const item = records instanceof Map ? records.get(id) : undefined;
  return item ? caseData(item) : null;
}

/** The case of a customer's user id (the executive customer page's address, as Django keys it). */
export function mockCaseOfUser(user: number): CaseData | null {
  const records = casesOrError();
  if (!(records instanceof Map)) return null;
  for (const item of records.values()) {
    const data = caseData(item);
    if (data.user === user) return data;
  }
  return null;
}

const docCount = (item: MockCase) => ({
  uploaded: item.documents.filter((doc) => doc.state === 'approved' || doc.state === 'review')
    .length,
  required: item.documents.length,
});

function nextDeadline(item: MockCase) {
  const upcoming = item.applications
    .filter(
      (app) =>
        app.deadline &&
        new Date(app.deadline).getTime() > Date.now() &&
        !app.result?.match(/submitted|accepted|rejected/),
    )
    .map((app) => app.deadline ?? '')
    .sort();
  return upcoming[0] ?? null;
}

function rowOf(item: MockCase): CaseRow {
  const { data } = item;
  return {
    id: data.id,
    name: data.name,
    file_number: data.file_number,
    degree: data.contract.degree,
    countries: data.contract.countries,
    stage: data.stage,
    contract: data.contract.kind,
    cv: item.cv,
    sop: item.sop,
    bot: data.bot.active,
    docs: docCount(item),
    last_activity: item.last_activity,
    supervisors: supervisorsOf(data.id),
  };
}

/** Who supervises a mock case: Maryam most, Ali some, and 1219 nobody (the manager's list). */
function supervisorsOf(id: number): CaseRow['supervisors'] {
  const moved = movedTo.get(id);
  if (moved) return [moved];
  if (id === 1219) return [];
  const maryam = { id: 7, name: 'مریم کاظمی' };
  return id % 3 === 0 ? [{ id: 11, name: 'علی نوری' }] : [maryam];
}

const KIND_COUNTRIES = [
  { id: 1, name: 'آلمان' },
  { id: 2, name: 'ایتالیا' },
  { id: 3, name: 'کانادا' },
];
const KIND_TEAMS = [
  { key: 'executive', name: 'تیم اجرا' },
  { key: 'visa', name: 'تیم ویزا' },
  { key: 'search', name: 'تیم سرچ' },
  { key: 'writing', name: 'تیم نگارش' },
];

/** The kinds of contract each built-in kind is sold in (Django: `TemplateService`). */
const KIND_TEMPLATES: Record<string, ServiceKind['templates']> = {
  admission: [
    { id: null, name: 'قرارداد استاندارد', mode: 'fixed' },
    { id: 7, name: 'پکیج آلمان', mode: 'fixed' },
  ],
  visa: [
    { id: null, name: 'قرارداد استاندارد', mode: 'optional' },
    { id: 8, name: 'قرارداد ویزا', mode: 'fixed' },
  ],
  search: [{ id: null, name: 'قرارداد استاندارد', mode: 'optional' }],
};

/** A new kind's first stages (Django: `service_types.STARTERS`). */
const KIND_STARTERS: Record<KindStarter, [string, boolean][]> = {
  empty: [],
  visa: [
    ['مدارک', false],
    ['گرفتن نوبت سفارت', false],
    ['جلسه‌ی سفارت', false],
    ['در انتظار نتیجه', false],
    ['صادر شد', true],
  ],
  simple: [
    ['شروع', false],
    ['در حال انجام', false],
    ['تمام شد', true],
  ],
};

/** Django's `save_stages`: the whole list in order, or the 409 code that refuses it (nothing changes). */
function saveKindStages(kind: ServiceKind, stages: StageBody[]): string | null {
  if (!kind.has_stages) return 'no_stages';
  const kept = new Set(stages.map((row) => row.id));
  const gone = kind.stages.filter((stage) => !kept.has(stage.id));
  if (gone.some((stage) => stage.services > 0)) return 'stage_in_use';
  if (gone.some((stage) => !stage.removable)) return 'built_in_stage';
  kind.stages = stages.map((row, index) => {
    const old = kind.stages.find((stage) => stage.id === row.id);
    const country = KIND_COUNTRIES.find((one) => one.id === row.country) ?? null;
    return {
      id: old?.id ?? newId(),
      key: old?.key ?? `stage-${String(index)}`,
      name: row.name,
      final: row.final,
      country,
      services: old?.services ?? 0,
      removable: old?.removable ?? true,
    };
  });
  return null;
}

/** The built-in kinds as Django makes them (`sync.CONTRACT_KINDS`, `stages.KIND_STAGES`). */
function kindsList(): ServiceKind[] {
  const stage = (id: number, key: string, name: string, final = false, keyed = false) => ({
    id,
    key,
    name,
    final,
    country: null,
    services: key === 'documents' ? 3 : 0,
    removable: !keyed && key !== 'documents',
  });
  const kind = (
    id: number,
    key: string,
    name: string,
    team: string,
    stages: ServiceKind['stages'],
    extra: Partial<ServiceKind> = {},
  ): ServiceKind => ({
    id,
    key,
    name,
    team,
    needs_country: true,
    is_active: true,
    order: id,
    built_in: true,
    tool: key === 'search' ? null : (key as ServiceKind['tool']),
    services: 4,
    has_stages: true,
    follows_case: key === 'admission',
    templates: KIND_TEMPLATES[key] ?? [],
    stages,
    ...extra,
  });
  mockKinds ??= [
    kind(1, 'admission', 'پذیرش', 'executive', [
      stage(11, 'documents', 'مدارک', false, true),
      stage(12, 'applying', 'اپلای', false, true),
      stage(13, 'admitted', 'پذیرش گرفت', true, true),
    ]),
    kind(2, 'visa', 'ویزا', 'visa', [
      stage(21, 'documents', 'مدارک ویزا', false, true),
      stage(22, 'granted', 'ویزا صادر شد', true, true),
    ]),
    kind(3, 'search', 'سرچ', 'search', [
      stage(31, 'interests', 'گرفتن علاقه‌ها'),
      stage(32, 'list', 'لیست اولیه'),
      stage(33, 'approved', 'تأیید مشتری', true),
    ]),
    kind(4, 'writing', 'نگارش', 'writing', [], { needs_country: false, has_stages: false }),
  ];
  return mockKinds;
}

const kindsData = (): ServiceKindsData => ({
  kinds: kindsList(),
  teams: KIND_TEAMS,
  countries: KIND_COUNTRIES,
});

/** The manager's team page (GET manager/team/), from the mock cases' supervisors. */
function teamData(cases: MockCase[]): TeamData {
  const people = SERVICE_STAFF.map((person) => {
    const theirs = cases.filter((item) =>
      supervisorsOf(item.data.id).some((one) => one.id === person.id),
    );
    const waiting = theirs.filter((item) => item.unread > 0);
    return {
      id: person.id,
      name: person.name,
      team: person.team ?? 'executive',
      countries: person.countries,
      capacity: capacities.has(person.id)
        ? (capacities.get(person.id) ?? null)
        : (STAFF_CAPACITY[person.id] ?? null),
      scopes: STAFF_SCOPES[person.id] ?? [],
      cases: theirs.length,
      waiting: waiting.length,
      waiting_since: waiting.length ? ago(2 * DAY) : null,
      services: person.services,
      tasks: person.id === 7 ? 6 : 2,
      overdue: person.id === 7 ? 2 : 0,
    };
  }).sort((a, b) => b.waiting - a.waiting || b.overdue - a.overdue || b.cases - a.cases);
  return {
    people,
    totals: {
      cases: cases.length,
      waiting: cases.filter((item) => item.unread > 0).length,
      no_supervisor: cases.filter((item) => supervisorsOf(item.data.id).length === 0).length,
      unowned_services: cases.flatMap((item) => item.services).filter((one) => !one.owner).length,
    },
  };
}

const PERSON_CASES_PAGE = 20;

/** A person's open cases: those they supervise, not closed. */
const openCasesOf = (all: MockCase[], person: number) =>
  all.filter(
    (item) =>
      item.data.stage !== 'closed' && supervisorsOf(item.data.id).some((one) => one.id === person),
  );

/** Capacity the manager set per person in the mock (PATCH manager/team/<id>/capacity/). */
const capacities = new Map<number, number | null>([[7, 12]]);

/** The manager's team report (GET manager/report/, Django: team_report.py), from the team page. */
function teamReportData(cases: MockCase[], url: URL): TeamReportData {
  const team = teamData(cases);
  const against = url.searchParams.get('against') === 'year' ? 'year' : 'previous';
  const day = (offset: number) => new Date(Date.now() - offset * DAY).toISOString().slice(0, 10);
  return {
    period: { start: day(20), end: day(0) },
    compared: { start: day(50), end: day(21), against },
    numbers: {
      submitted: 18,
      results: 9,
      accepted: 6,
      granted: 3,
      refused: 1,
      same_day: 82,
      median_minutes: 95,
      answered: 140,
      on_time: 88,
    },
    against: {
      submitted: 14,
      results: 7,
      accepted: 4,
      granted: 3,
      refused: 2,
      same_day: 76,
      median_minutes: 130,
      answered: 121,
      on_time: 91,
    },
    goals: { same_day: 90, on_time: 90 },
    alerts: {
      unowned_services: team.totals.unowned_services,
      waiting_over_day: team.totals.waiting,
      documents_waiting: 4,
      documents_oldest_at: ago(3 * DAY),
      idle: 1,
      missed: 1,
      no_supervisor: team.totals.no_supervisor,
      visas_waiting: 2,
    },
    months: Array.from({ length: 6 }, (_, index) => ({
      month: day((5 - index) * 30).slice(0, 7) + '-01',
      submitted: 10 + index * 2,
      accepted: 3 + index,
      visas: 1 + (index % 3),
    })),
    stages: [
      {
        key: 'admission',
        name: 'پذیرش',
        open: 9,
        stages: [
          { name: 'جمع کردن مدارک', open: 4, median_days: 18 },
          { name: 'ثبت درخواست', open: 3, median_days: 6 },
          { name: null, open: 2, median_days: null },
        ],
      },
    ],
    people: team.people.map((person, index) => ({
      ...person,
      capacity: capacities.get(person.id) ?? null,
      scopes: [{ kind: 'admission', country: 'DE', leads: index === 0 }],
      now: { accepted: 2 + index, median_minutes: 60 + index * 30, answered: 30, on_time: 90 },
      against: { accepted: 1 + index, median_minutes: 90, answered: 25, on_time: 85 },
    })),
    countries: [{ country: 'DE', submitted: 12, accepted: 4, rejected: 2, waiting: 6 }],
    idle: [
      { id: 1, user: 101, name: 'سارا محمدی', stage: 'applying', days: 17, supervisors: ['مریم'] },
    ],
    missed: [
      {
        application: 1,
        applicant: { id: 1, user: 101, name: 'سارا محمدی' },
        university: 'TU Berlin',
        deadline: day(4),
        reason: null,
      },
    ],
  };
}

function boardStatus(app: CaseApplication, item: MockCase): BoardItem['status'] {
  if (app.result && APPLIED.has(app.result)) return 'submitted';
  if (app.approval === 'pending') return 'waiting_approval';
  if (app.fee && app.payment === 'pending') return 'fee_unpaid';
  if (item.sop !== null && item.sop !== 'final') return 'sop_missing';
  return 'ready';
}

function record(item: MockCase, text: string) {
  item.history.unshift({ id: newId(), text, at: new Date().toISOString() });
  item.last_activity = new Date().toISOString();
}

type MockBotSettings = Omit<BotSettings, 'limits'>;

/** Each case's bot settings (scorize-revolution `ApplicantBotSettings`); a case without one has the defaults. */
const botSettings = new Map<number, MockBotSettings>();

function settingsOf(id: number): MockBotSettings {
  let settings = botSettings.get(id);
  if (!settings) {
    settings = {
      days: [0, 1, 2, 3, 4],
      start_hour: 9,
      end_hour: 17,
      daily_max: 250,
      reminder_days: 14,
      reminders: 2,
      fallback_timezone: 'Europe/Berlin',
      // Mahsa's bot paused itself after too many bounces.
      paused: id === 1215 ? 'bounces' : null,
      paused_at: id === 1215 ? new Date(Date.now() - 5 * 3_600_000).toISOString() : null,
    };
    botSettings.set(id, settings);
  }
  return settings;
}

function botSettingsJson(id: number): BotSettings {
  const rules = mockBotRules();
  return {
    ...settingsOf(id),
    limits: {
      days: rules.allowed_days,
      earliest_hour: rules.earliest_hour,
      latest_hour: rules.latest_hour,
      daily_max: rules.per_mailbox_daily,
      min_reminder_days: rules.min_reminder_days,
      max_reminders: rules.max_reminders,
    },
  };
}

function caseOr404(params: Record<string, unknown>) {
  const all = casesOrError();
  if (all instanceof Response) return all;
  return all.get(Number(params['id'])) ?? notFound();
}

/** A task created from the case page shows under "open tasks" (called by the tasks mock). */
export function addCaseTask(task: NewTask) {
  if (!cases) return;
  for (const item of cases.values())
    if (item.data.user === task.user) {
      item.data.tasks.push({ id: newId(), text: task.text, due_at: dueAtOf(task) });
      record(item, `${SUPERVISOR_NAME} کار «${task.text}» را ساخت`);
    }
}

// ── Reports and CSV import ───────────────────────────────────────────────────────────────────

/** Applications sent per month before this one (oldest first): history the seeds don't hold. */
const MONTH_HISTORY: [submitted: number, accepted: number][] = [
  [6, 1],
  [9, 2],
  [11, 3],
  [8, 4],
  [13, 3],
];
const PERIOD_SCALE: Record<string, number> = { month: 1, last_month: 0.7, quarter: 2.4 };

function reportOf(list: MockCase[], period: string): ReportsData {
  const scale = PERIOD_SCALE[period] ?? 1;
  const apps = list.flatMap((item) => item.applications.map((app) => ({ item, app })));
  const now = new Date();
  const monthStart = (back: number) => new Date(now.getFullYear(), now.getMonth() - back, 1);
  const thisMonth = apps.filter(({ app }) => app.result && APPLIED.has(app.result)).length;
  const months = [
    // A day in each month (Django counts months in the user's calendar: Jalali in Persian).
    ...MONTH_HISTORY.map(([submitted, accepted], index) => ({
      month: ago((MONTH_HISTORY.length - index) * 30 * DAY),
      submitted,
      accepted,
    })),
    {
      month: now.toISOString(),
      submitted: thisMonth,
      accepted: apps.filter(({ app }) => app.result === 'accepted').length,
    },
  ];
  const byCountry = new Map<string, ReportsData['countries'][number]>();
  for (const { item, app } of apps) {
    if (!app.result || !APPLIED.has(app.result)) continue;
    const country = item.data.contract.countries[0] ?? '—';
    const row = byCountry.get(country) ?? {
      country,
      submitted: 0,
      accepted: 0,
      rejected: 0,
      waiting: 0,
    };
    row.submitted++;
    if (app.result === 'accepted') row.accepted++;
    else if (app.result === 'rejected') row.rejected++;
    else row.waiting++;
    byCountry.set(country, row);
  }
  const missed = apps
    .filter(
      ({ app }) =>
        app.deadline &&
        new Date(app.deadline).getTime() < Date.now() &&
        (!app.result || !APPLIED.has(app.result)),
    )
    .slice(0, 3)
    .map(({ item, app }, index) => ({
      application: app.id,
      applicant: { id: item.data.id, name: item.data.name },
      university: app.university,
      deadline: app.deadline ?? '',
      reason: index === 0 ? 'SOP به‌موقع آماده نشد؛ نسخه‌ی دوم ۴ روز در تیم نگارش ماند.' : null,
    }));
  const idle = list
    .filter((item) => item.data.stage !== 'closed')
    .map((item) => ({
      id: item.data.id,
      name: item.data.name,
      stage: item.data.stage,
      days: Math.floor((Date.now() - new Date(item.last_activity).getTime()) / DAY),
    }))
    .filter((item) => item.days > 14)
    .sort((a, b) => b.days - a.days);
  const emails = list.flatMap((item) => item.emails.filter((email) => email.sent_at));
  const waitingDocs = list.flatMap((item) =>
    item.documents.filter((doc) => doc.state === 'review'),
  );
  return {
    start: monthStart(period === 'quarter' ? 2 : period === 'last_month' ? 1 : 0).toISOString(),
    end: (period === 'last_month'
      ? new Date(now.getFullYear(), now.getMonth(), 0)
      : now
    ).toISOString(),
    submitted: { count: Math.round(thisMonth * scale), change: period === 'quarter' ? 9 : 5 },
    accepted: {
      count: Math.round((months.at(-1)?.accepted ?? 0) * scale),
      results: Math.round(11 * scale),
    },
    on_time: { percent: period === 'last_month' ? 86 : 92, goal: 90 },
    documents_waiting: {
      count: waitingDocs.length,
      oldest_at: waitingDocs.length ? ago(2 * DAY) : null,
    },
    months,
    countries: [...byCountry.values()].sort((a, b) => b.submitted - a.submitted),
    missed,
    replies: {
      median_minutes: 180,
      same_day: 84,
      goal: 90,
      slowest: { applicant: list[0]?.data.name ?? '', minutes: 3 * 24 * 60 },
      urgent_max_minutes: 110,
    },
    idle,
    bot: {
      sent: emails.length,
      replied: emails.filter((email) => email.status === 'replied').length,
      active: list.filter((item) => item.data.bot.active).length,
      applying: list.filter((item) => item.data.stage === 'applying').length,
      stopped: list.filter((item) => item.data.bot.problems.length > 0).length,
    },
  };
}

const isResult = (value: string): value is ApplicationResult =>
  APPLICATION_RESULTS.includes(value as ApplicationResult);

/** Checked files waiting for the supervisor's go-ahead, by token. */
const imports = new Map<string, ImportRow[]>();

function previewImport(
  all: Map<number, MockCase>,
  name: string,
  size: number,
  text: string,
): ImportPreview | null {
  const [header = '', ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split(',').map((column) => column.trim().toLowerCase());
  const at = (column: string) => columns.indexOf(column);
  if (['file', 'university', 'result'].some((column) => at(column) === -1)) return null;
  const byFile = new Map([...all.values()].map((item) => [item.data.file_number, item]));
  const rows: ImportRow[] = lines
    .map((line, index) => ({ cells: line.split(',').map((cell) => cell.trim()), line: index + 2 }))
    .filter(({ cells }) => cells.some(Boolean))
    .map(({ cells, line }) => {
      const fileNumber = Number(cells[at('file')]) || null;
      const university = cells[at('university')] ?? '';
      const program = at('program') === -1 ? '' : (cells[at('program')] ?? '');
      const result = cells[at('result')] ?? '';
      const item = fileNumber === null ? undefined : byFile.get(fileNumber);
      const base = { line, file_number: fileNumber, university, program, old: null, new: null };
      if (!university || !result)
        return { ...base, applicant: null, change: 'skip', problem: 'missing_column' };
      if (!item) return { ...base, applicant: null, change: 'skip', problem: 'case_not_found' };
      const applicant = { id: item.data.id, name: item.data.name };
      if (!isResult(result)) return { ...base, applicant, change: 'skip', problem: 'bad_result' };
      const existing = item.applications.find(
        (app) => app.university.toLowerCase() === university.toLowerCase(),
      );
      if (!existing) return { ...base, applicant, new: result, change: 'add', problem: null };
      return {
        ...base,
        applicant,
        old: existing.result,
        new: result,
        change: existing.result === result ? 'same' : 'update',
        problem: null,
      };
    });
  const counts = { update: 0, add: 0, same: 0, skip: 0 };
  for (const row of rows) counts[row.change]++;
  return { token: String(newId()), file: { name, size, rows: rows.length }, counts, rows };
}

// ── Handlers ─────────────────────────────────────────────────────────────────────────────────

export const supervisorHandlers = [
  http.get(`${API}/today/:section?`, ({ request, params }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const list = [...all.values()];
    const horizon = Date.now() + 14 * DAY;
    const board: BoardItem[] = list
      .flatMap((item) =>
        item.applications
          .filter((app) => {
            if (!app.deadline) return false;
            const time = new Date(app.deadline).getTime();
            return time > Date.now() && time <= horizon;
          })
          .map((app) => ({
            application: app.id,
            applicant: { id: item.data.id, name: item.data.name },
            university: app.university,
            program: app.program,
            deadline: app.deadline ?? '',
            status: boardStatus(app, item),
          })),
      )
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
    const waiting: WaitingCase[] = list
      .filter((item) => item.todo)
      .map((item) => ({
        id: item.data.id,
        name: item.data.name,
        file_number: item.data.file_number,
        degree: item.data.contract.degree,
        countries: item.data.contract.countries,
        todo: item.todo?.text ?? '',
        urgent: item.todo?.urgent ?? false,
        next_deadline: nextDeadline(item),
        docs: docCount(item),
      }))
      .sort(
        (a, b) =>
          Number(b.urgent) - Number(a.urgent) ||
          (a.next_deadline ?? '~').localeCompare(b.next_deadline ?? '~'),
      );
    const counts = Object.fromEntries(
      (['documents', 'writing', 'applying', 'admitted', 'visa', 'on_hold', 'closed'] as const).map(
        (stage) => [stage, list.filter((item) => item.data.stage === stage).length],
      ),
    ) as TodayData['counts'];
    if (params.section === 'board') return HttpResponse.json(pageOf(request, board, 20));
    if (params.section === 'waiting') return HttpResponse.json(pageOf(request, waiting, 20));
    if (params.section === 'counts') return HttpResponse.json(counts);
    return HttpResponse.json<TodayData>({ board, waiting, counts });
  }),

  http.get(`${API}/cases/export/`, ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').map(Number);
    const lines = ['file,applicant,university,program,deadline,result'];
    for (const id of ids) {
      const item = all.get(id);
      for (const app of item?.applications ?? [])
        lines.push(
          [
            id,
            item?.data.name,
            app.university,
            app.program,
            app.deadline?.slice(0, 10) ?? '',
            app.result ?? '',
          ].join(','),
        );
    }
    return new HttpResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="applications.csv"',
      },
    });
  }),

  http.get(`${API}/cases/`, ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const params = new URL(request.url).searchParams;
    const page = Math.max(1, Number(params.get('page')) || 1);
    const stage = params.get('stage');
    const bot = params.get('bot');
    const search = (params.get('search') ?? '').trim().toLowerCase();
    const rows = [...all.values()]
      .filter(
        (item) =>
          !search ||
          [item.data.name, String(item.data.file_number), item.data.email].some((value) =>
            value.toLowerCase().includes(search),
          ),
      )
      .filter((item) => bot === null || item.data.bot.active === (bot === 'on'))
      .map(rowOf)
      // The manager's list (`scope=all`): one supervisor's cases, or nobody's.
      .filter((row) => {
        const supervisor = params.get('scope') === 'all' ? params.get('supervisor') : null;
        if (supervisor === null) return true;
        if (supervisor === 'none') return row.supervisors.length === 0;
        return row.supervisors.some((person) => String(person.id) === supervisor);
      });
    const counts = { all: rows.length } as Record<StageFilter, number>;
    for (const value of [
      'documents',
      'writing',
      'applying',
      'admitted',
      'visa',
      'on_hold',
      'closed',
    ] as const)
      counts[value] = rows.filter((row) => row.stage === value).length;
    const filtered = stage ? rows.filter((row) => row.stage === stage) : rows;
    return HttpResponse.json({
      count: filtered.length,
      page_size: CASES_PAGE,
      counts,
      results: filtered.slice((page - 1) * CASES_PAGE, page * CASES_PAGE),
    });
  }),

  http.get(`${API}/manager/team/`, () => {
    const all = casesOrError();
    return all instanceof Response ? all : HttpResponse.json(teamData([...all.values()]));
  }),

  http.get(`${API}/manager/report/`, ({ request }) => {
    const all = casesOrError();
    return all instanceof Response
      ? all
      : HttpResponse.json(teamReportData([...all.values()], new URL(request.url)));
  }),

  http.patch(`${API}/manager/team/:id/capacity/`, async ({ params, request }) => {
    const body = (await request.json()) as { capacity: number | null };
    capacities.set(Number(params.id), body.capacity);
    return HttpResponse.json({ capacity: body.capacity });
  }),

  // The manager's service settings (Django: api/supervisor/v1/service_types.py).
  http.get(`${API}/manager/service-types/`, () => {
    const all = casesOrError();
    return all instanceof Response ? all : HttpResponse.json(kindsData());
  }),
  http.post(`${API}/manager/service-types/`, async ({ request }) => {
    const { starter = 'empty', ...body } = (await request.json()) as Pick<
      ServiceKind,
      'name' | 'team' | 'needs_country' | 'is_active'
    > & { starter?: KindStarter };
    const kinds = kindsList();
    kinds.push({
      ...body,
      id: newId(),
      key: `kind-${String(kinds.length)}`,
      order: kinds.length,
      built_in: false,
      tool: null,
      services: 0,
      has_stages: true,
      follows_case: false,
      templates: [],
      stages: KIND_STARTERS[starter].map(([name, final], index) => ({
        id: newId(),
        key: `stage-${String(index + 1)}`,
        name,
        final,
        country: null,
        services: 0,
        removable: true,
      })),
    });
    return HttpResponse.json(kindsData(), { status: 201 });
  }),
  http.patch(`${API}/manager/service-types/:id/`, async ({ params, request }) => {
    const kind = kindsList().find((one) => one.id === Number(params['id']));
    if (!kind) return new HttpResponse(null, { status: 404 });
    const { stages, ...fields } = (await request.json()) as Partial<ServiceKind> & {
      stages?: StageBody[];
    };
    if (
      fields.needs_country !== undefined &&
      fields.needs_country !== kind.needs_country &&
      (kind.built_in || kind.services > 0)
    )
      return HttpResponse.json({ code: 'needs_country' }, { status: 409 });
    // One transaction: a refused stage list leaves the fields unchanged too.
    const before = kind.stages;
    const refused = stages ? saveKindStages(kind, stages) : null;
    if (refused) {
      kind.stages = before;
      return HttpResponse.json({ code: refused }, { status: 409 });
    }
    Object.assign(kind, fields);
    return HttpResponse.json(kindsData());
  }),
  http.put(`${API}/manager/service-types/:id/stages/`, async ({ params, request }) => {
    const kind = kindsList().find((one) => one.id === Number(params['id']));
    if (!kind) return new HttpResponse(null, { status: 404 });
    const { stages } = (await request.json()) as { stages: StageBody[] };
    const refused = saveKindStages(kind, stages);
    if (refused) return HttpResponse.json({ code: refused }, { status: 409 });
    return HttpResponse.json(kindsData());
  }),

  // One person's open cases, to choose which to move (Django: manager.py PersonCasesView).
  http.get(`${API}/manager/team/:id/cases/`, ({ params, request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const person = Number(params.id);
    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.trim() ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const theirs = openCasesOf([...all.values()], person)
      .filter((item) => !search || item.data.name.includes(search))
      .sort(
        (a, b) =>
          Number(b.unread > 0) - Number(a.unread > 0) || a.data.name.localeCompare(b.data.name),
      );
    const rows = theirs.map((item) => ({
      id: item.data.id,
      name: item.data.name,
      file_number: item.data.id,
      services: item.services
        .filter((service) => service.owner?.id === person)
        .map((service) => ({ kind_name: service.name, country: service.country })),
      waiting_since: item.unread > 0 ? ago(2 * DAY) : null,
      filled:
        supervisorsOf(item.data.id).length === 1
          ? item.services.filter((one) => !one.owner).length
          : 0,
    }));
    const data: PersonCasesData = {
      count: rows.length,
      page_size: PERSON_CASES_PAGE,
      summary: {
        cases: rows.length,
        services: rows.reduce((sum, row) => sum + row.services.length, 0),
        waiting: rows.filter((row) => row.waiting_since).length,
        filled: rows.reduce((sum, row) => sum + row.filled, 0),
      },
      results: rows.slice((page - 1) * PERSON_CASES_PAGE, page * PERSON_CASES_PAGE),
    };
    return HttpResponse.json(data);
  }),

  // Django: their own team or the executive team, and only services the target may own.
  http.post(`${API}/manager/move/`, async ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const body = (await request.json()) as { person: number; to: number; cases?: number[] };
    const source = SERVICE_STAFF.find((person) => person.id === body.person);
    const target = SERVICE_STAFF.find((person) => person.id === body.to);
    if (
      !target ||
      body.to === body.person ||
      (target.team !== 'executive' && target.team !== source?.team)
    )
      return HttpResponse.json(
        { to: ['Choose an active person of their team or the executive team.'] },
        { status: 400 },
      );
    const theirs = openCasesOf([...all.values()], body.person).filter(
      (item) => !body.cases || body.cases.includes(item.data.id),
    );
    if (!theirs.length)
      return HttpResponse.json(
        { detail: 'None of these cases is theirs any more.', code: 'nothing_to_move' },
        { status: 409 },
      );
    let services = 0;
    let filled = 0;
    for (const item of theirs) {
      const alone = supervisorsOf(item.data.id).length === 1;
      movedTo.set(item.data.id, { id: target.id, name: target.name });
      item.services = item.services.map((service) => {
        if (service.owner?.id === body.person) services += 1;
        else if (!(alone && !service.owner)) return service;
        else filled += 1;
        return { ...service, owner: { id: target.id, name: target.name } };
      });
    }
    return HttpResponse.json({ cases: theirs.length, services, filled });
  }),

  http.get(`${API}/cases/:id/`, ({ params }) => {
    const item = caseOr404(params);
    return item instanceof Response ? item : HttpResponse.json(caseData(item));
  }),

  // SVC2: who may own a service, and handing it over (managers only; the mock supervisor is one).
  http.get(`${API}/cases/:id/services/:service/owner/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((entry) => entry.id === Number(params['service']));
    if (!service) return notFound();
    const results = SERVICE_STAFF.filter(
      (person) => person.team === 'executive' || person.team === service.kind,
    );
    const team = results.filter((person) => person.team === service.kind);
    const suggested =
      (team.length ? team : results).find(
        (person) => service.country && person.countries.includes(service.country),
      ) ?? null;
    return HttpResponse.json({ service, results, suggested: suggested?.id ?? null });
  }),

  http.post(`${API}/cases/:id/services/:service/owner/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((entry) => entry.id === Number(params['service']));
    if (!service) return notFound();
    if (service.status === 'closed')
      return HttpResponse.json({ detail: 'This service is closed.' }, { status: 409 });
    const { owner } = (await request.json()) as { owner: number };
    const person = SERVICE_STAFF.find(
      (entry) => entry.id === owner && (entry.team === 'executive' || entry.team === service.kind),
    );
    if (!person)
      return HttpResponse.json(
        { owner: ["Choose an active person of the service's team."] },
        { status: 400 },
      );
    service.owner = { id: person.id, name: person.name };
    record(item, `مسئول خدمت ${service.name} · ${service.country ?? ''}: ${person.name}`);
    return new HttpResponse(null, { status: 204 });
  }),

  // SVC4: one service with its stages (and a visa's results); its stage; the viewer's services.
  http.get(`${API}/cases/:id/services/:service/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((entry) => entry.id === Number(params['service']));
    if (!service) return notFound();
    const visa = service.kind === 'visa';
    return HttpResponse.json({
      service,
      stages: visa ? VISA_STAGES : ADMISSION_STAGES,
      // Admission follows the case's stage (SVC6).
      editable: visa && service.status !== 'closed',
      follows_case: !visa,
      visa: visa ? visaResultsOf(service.id) : null,
      countries: visa ? SCOPE_COUNTRIES : null,
    });
  }),

  http.post(`${API}/cases/:id/services/:service/visa/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((entry) => entry.id === Number(params['service']));
    if (service?.kind !== 'visa') return notFound();
    const form = await request.formData();
    const status = form.get('status') as ServiceVisaResult['status'];
    const result: ServiceVisaResult = {
      id: newId(),
      title: form.get('title') as string,
      status,
      embassy_id: Number(form.get('embassy')),
      embassy:
        SCOPE_COUNTRIES.find((country) => country.id === Number(form.get('embassy')))?.name ?? '',
      appointment_at: (form.get('appointment_at') as string | null) || null,
      resolved_at: (form.get('resolved_at') as string | null) || null,
      note: (form.get('note') as string | null) || null,
      proof: form.get('appointment_proof') instanceof File ? '#' : null,
    };
    visaResultsOf(service.id).unshift(result);
    // Django: the visa service follows its result (client_services/stages.py).
    const key = {
      getting_appointment: 'appointment',
      pending_appointment: 'interview',
      pending_result: 'decision',
      granted: 'granted',
      refused: 'refused',
      missed_appointment: 'appointment',
      canceled_appointment: 'appointment',
    }[status];
    service.stage = VISA_STAGES.find((stage) => stage.key === key) ?? service.stage ?? null;
    return HttpResponse.json(result, { status: 201 });
  }),

  http.post(`${API}/cases/:id/services/:service/stage/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((entry) => entry.id === Number(params['service']));
    if (!service) return notFound();
    const { stage } = (await request.json()) as { stage: string };
    const found = (service.kind === 'visa' ? VISA_STAGES : []).find((entry) => entry.key === stage);
    if (!found) return HttpResponse.json({ stage: ['invalid'] }, { status: 400 });
    service.stage = found;
    record(item, `مرحله‌ی ${service.name}: ${found.name}`);
    return new HttpResponse(null, { status: 204 });
  }),

  // SVC5: supervisors' scopes (managers) and where they differ from today's rule.
  http.get(`${API}/scopes/`, () => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    const covered = new Set(mockScopes.filter((scope) => !scope.kind).map((scope) => scope.staff));
    const results = covered.has(11)
      ? []
      : [
          {
            staff: 11,
            staff_name: 'علی نوری',
            case: 1227,
            case_name: 'رضا احمدی',
            side: 'old_only' as const,
          },
        ];
    return HttpResponse.json({
      applied: false,
      people: SCOPE_PEOPLE,
      scopes: mockScopes,
      kinds: [
        { key: 'admission', name: 'پذیرش', needs_country: true },
        { key: 'visa', name: 'ویزا', needs_country: true },
        { key: 'search', name: 'سرچ', needs_country: false },
      ],
      countries: SCOPE_COUNTRIES,
      differences: { count: results.length, results },
      domains: scopeDomains(),
    });
  }),

  http.post(`${API}/scopes/`, async ({ request }) => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    const body = (await request.json()) as {
      staff: number;
      kind: string | null;
      country: number | null;
      leads?: boolean;
    };
    if (
      mockScopes.some(
        (scope) =>
          scope.staff === body.staff &&
          (scope.kind?.key ?? null) === body.kind &&
          (scope.country?.id ?? null) === body.country,
      )
    )
      return HttpResponse.json({ detail: 'This person already has this scope.' }, { status: 409 });
    const scope = {
      id: newId(),
      staff: body.staff,
      kind: body.kind ? { key: body.kind, name: SCOPE_KIND_NAMES[body.kind] ?? body.kind } : null,
      country: SCOPE_COUNTRIES.find((country) => country.id === body.country) ?? null,
      leads: body.leads ?? false,
    };
    mockScopes.push(scope);
    return HttpResponse.json(scope, { status: 201 });
  }),

  // Django's `access.scopes_from_countries`: an every-kind scope for each of a person's countries.
  http.post(`${API}/scopes/from-countries/`, () => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    let made = 0;
    for (const person of SCOPE_PEOPLE)
      for (const name of person.countries) {
        const country = SCOPE_COUNTRIES.find((entry) => entry.name === name);
        if (!country) continue;
        const has = mockScopes.some(
          (scope) => scope.staff === person.id && !scope.kind && scope.country?.id === country.id,
        );
        if (has) continue;
        mockScopes.push({ id: newId(), staff: person.id, kind: null, country, leads: false });
        made += 1;
      }
    return HttpResponse.json({ made });
  }),

  // A domain lead («سرپرست دامنه») chooses the owners of its services.
  http.patch(`${API}/scopes/:scope/`, async ({ params, request }) => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    const scope = mockScopes.find((entry) => entry.id === Number(params['scope']));
    if (!scope) return HttpResponse.json({ detail: 'Not found.' }, { status: 404 });
    scope.leads = ((await request.json()) as { leads: boolean }).leads;
    return HttpResponse.json(scope);
  }),

  http.delete(`${API}/scopes/:scope/`, ({ params }) => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    mockScopes = mockScopes.filter((scope) => scope.id !== Number(params['scope']));
    return new HttpResponse(null, { status: 204 });
  }),

  // «وضعیت خدمت‌ها»: how the services are answered, per owner, per team and for everyone.
  http.get(`${API}/services/report/`, ({ request }) => {
    if (storage.get() !== SUPERVISOR) return forbidden();
    const period = new URL(request.url).searchParams.get('period') ?? 'month';
    const days = { week: 7, month: 30, quarter: 90 }[period];
    if (!days) return HttpResponse.json({ period: ['invalid'] }, { status: 400 });
    const scale = days / 30;
    // [id, name, team, services, waiting (today's), answered a month, median minutes, slow a month]
    const people: [
      number | null,
      string | null,
      string | null,
      number,
      number,
      number,
      number | null,
      number,
    ][] = [
      [21, 'نگار صادقی', 'visa', 6, 2, 14, 95, 1],
      [7, 'مریم کاظمی', 'executive', 18, 0, 40, 40, 0],
      [9, 'علی نوری', 'executive', 11, 1, 20, 420, 4],
      [31, 'امید جعفری', 'search', 5, 0, 8, 200, 1],
      [null, null, null, 3, 1, 0, null, 0],
    ];
    const owners = people
      .map(([id, name, team, services, waiting, answered, median, slow]) => ({
        id,
        name,
        team,
        services,
        waiting,
        answered: Math.round(answered * scale),
        median_minutes: median,
        slow: Math.round(slow * scale),
      }))
      .sort((a, b) => b.waiting - a.waiting);
    type Row = (typeof owners)[number];
    const sum = (rows: Row[]) => {
      const answered = rows.reduce((n, row) => n + row.answered, 0);
      const timed = rows.filter((row) => row.median_minutes !== null && row.answered);
      return {
        services: rows.reduce((n, row) => n + row.services, 0),
        waiting: rows.reduce((n, row) => n + row.waiting, 0),
        answered,
        // The mock weighs the medians; Django takes the median of every answer.
        median_minutes: answered
          ? Math.round(
              timed.reduce((n, row) => n + (row.median_minutes ?? 0) * row.answered, 0) / answered,
            )
          : null,
        slow: rows.reduce((n, row) => n + row.slow, 0),
      };
    };
    const teams = [...new Set(owners.map((row) => row.team))]
      .map((team) => ({ team, ...sum(owners.filter((row) => row.team === team)) }))
      .sort((a, b) => (a.team ?? '').localeCompare(b.team ?? ''));
    return HttpResponse.json({ days, total: sum(owners), owners, teams });
  }),

  http.get(`${API}/services/mine/`, () => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    // The mock supervisor is SupportStaff 7 (src/mocks/handlers.ts).
    const results = [...all.values()].flatMap((item) =>
      item.services
        .filter((service) => service.owner?.id === 7 && service.status !== 'closed')
        .map((service) => ({
          ...service,
          case: item.data.id,
          case_name: item.data.name,
          unread: item.data.id === 1240 ? 1 : 0,
          last_message_at: item.last_activity,
        })),
    );
    results.sort((a, b) => b.unread - a.unread);
    return HttpResponse.json({ count: results.length, results });
  }),

  http.put(`${API}/cases/:id/face/`, ({ params, request }) => {
    const item = caseOr404(params);
    return item instanceof Response ? item : putFace(item.data.user, request);
  }),

  http.post(`${API}/cases/:id/stage/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const { stage, note } = (await request.json()) as { stage: CaseStage; note: string };
    item.data.stage = stage;
    record(item, `${SUPERVISOR_NAME} وضعیت پرونده را تغییر داد${note ? `: ${note}` : ''}`);
    return new HttpResponse(null, { status: 204 });
  }),

  // The shared notebook (S61): the same list the sales mock shows on the customer.
  http.get(`${API}/cases/:id/notebook/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    importOldNotes(item.data.user, item.data.notes);
    return notebookOf(item.data.user, SUPERVISOR_NAME);
  }),
  http.post(`${API}/cases/:id/notebook/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    return addToNotebook(item.data.user, SUPERVISOR_NAME, 'supervisor', request);
  }),
  http.patch(`${API}/cases/:id/notebook/:note/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    return changeInNotebook(item.data.user, Number(params.note), SUPERVISOR_NAME, request);
  }),

  http.patch(`${API}/cases/:id/notes/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const body = (await request.json()) as Partial<Record<'supervisor' | 'manager', string>>;
    if (body.manager !== undefined && !item.data.notes.manager_editable) {
      return HttpResponse.json(
        { detail: 'Only managers write the manager note.' },
        { status: 403 },
      );
    }
    if (body.supervisor !== undefined) item.data.notes.supervisor = body.supervisor.trim();
    if (body.manager !== undefined) item.data.notes.manager = body.manager.trim();
    record(item, `${SUPERVISOR_NAME}: یادداشت ویرایش شد`);
    return HttpResponse.json(item.data.notes);
  }),

  // ── Documents ──
  http.get(`${API}/cases/:id/documents/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    return HttpResponse.json<CaseDocuments>({
      documents: item.documents,
      writing: item.writing,
      interests: item.interests,
      types: ['Passport', 'Language certificate', 'Recommendation letter'],
    });
  }),

  http.post(`${API}/cases/:id/documents/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const body = (await request.json()) as NewDocument;
    if (!body.name.trim()) return HttpResponse.json({ name: ['required'] }, { status: 400 });
    item.documents.push({
      id: newId(),
      name: body.name,
      deadline: body.deadline,
      state: 'missing',
      file: null,
      note: body.note || null,
    });
    record(item, `${SUPERVISOR_NAME} مدرک «${body.name}» را درخواست کرد`);
    return new HttpResponse(null, { status: 201 });
  }),

  http.post(`${API}/cases/:id/documents/:doc/review/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const doc = item.documents.find((entry) => entry.id === Number(params['doc']));
    if (!doc) return notFound();
    const { approved, note } = (await request.json()) as { approved: boolean; note: string };
    if (!approved && !note.trim())
      return HttpResponse.json({ note: ['required'] }, { status: 400 });
    doc.state = approved ? 'approved' : 'returned';
    doc.note = approved ? null : note;
    record(item, `${SUPERVISOR_NAME} «${doc.name}» را ${approved ? 'تأیید کرد' : 'برگرداند'}`);
    return new HttpResponse(null, { status: 204 });
  }),

  // ── Applications and the email bot ──
  http.get(`${API}/cases/:id/applications/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const sent = item.emails.filter((email) => email.sent_at).length;
    const settings = settingsOf(item.data.id);
    const stopped: BotStopReason[] = [];
    if (!item.data.bot.active) stopped.push('bot_off');
    if (!item.account) stopped.push('no_account');
    if (settings.paused) stopped.push(`paused_${settings.paused}`);
    if (!item.emails.some((email) => email.status === 'queued')) stopped.push('nothing_queued');
    return HttpResponse.json<CaseApplications>({
      applies: {
        used: item.applications.filter((app) => app.result && APPLIED.has(app.result)).length,
        total: item.applies_total,
      },
      bot: {
        active: item.data.bot.active,
        sent_today: item.data.bot.active ? item.bot_today : 0,
        daily_limit: settings.daily_max,
        account: item.account,
        problems: item.data.bot.problems,
        stopped,
      },
      applications: item.applications.map(applicationRow),
      emails: {
        sent,
        total: item.emails.length,
        replied: item.emails.filter((email) => email.status === 'replied').length,
      },
      credentials: [
        ...(item.uni_assist.username
          ? [
              { label: 'uni-assist · نام کاربری', value: item.uni_assist.username, secret: false },
              { label: 'uni-assist · رمز عبور', value: item.uni_assist.password, secret: true },
            ]
          : []),
        ...item.credentials,
      ],
      uni_assist: {
        ...item.uni_assist,
        available:
          item.data.contract.countries.includes(GERMANY) ||
          item.applications.some((app) => app.country === GERMANY),
        applications: item.applications.filter((app) => app.uni_assist).length,
        country: GERMANY,
      },
    });
  }),

  http.patch(`${API}/cases/:id/uni-assist/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    item.uni_assist = (await request.json()) as UniAssistAccount;
    const applications = item.applications.filter((app) => app.uni_assist).length;
    record(item, `${SUPERVISOR_NAME} حساب یونی‌اسیست را ذخیره کرد`);
    return HttpResponse.json({
      ...item.uni_assist,
      available: true,
      applications,
      country: GERMANY,
    });
  }),

  http.post(`${API}/cases/:id/applications/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const { service: from, ...values } = (await request.json()) as ApplicationInput;
    if (!values.university.trim())
      return HttpResponse.json({ university: ['required'] }, { status: 400 });
    // SVC9: added from an admission service's tab, it's for that service's country.
    const service =
      from === undefined ? null : item.services.find((entry) => entry.id === from && entry.country);
    if (from !== undefined && !service)
      return HttpResponse.json({ service: ['invalid'] }, { status: 400 });
    const country = service?.country ?? item.data.contract.countries[0] ?? null;
    if (values.uni_assist && country !== GERMANY)
      return HttpResponse.json({ uni_assist: ['not_germany'] }, { status: 400 });
    item.applications.push({ ...values, country, id: newId(), approval: 'pending' });
    record(item, `${SUPERVISOR_NAME} اپلای ${values.university} را اضافه کرد`);
    return new HttpResponse(null, { status: 201 });
  }),

  http.patch(`${API}/cases/:id/applications/:app/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const app = item.applications.find((entry) => entry.id === Number(params['app']));
    if (!app) return notFound();
    const values = (await request.json()) as ApplicationInput;
    if (values.uni_assist && app.country !== GERMANY)
      return HttpResponse.json({ uni_assist: ['not_germany'] }, { status: 400 });
    const resultChanged = values.result !== app.result;
    Object.assign(app, values);
    record(
      item,
      resultChanged && values.result
        ? `${SUPERVISOR_NAME} نتیجه‌ی ${app.university} را به‌روز کرد`
        : `${SUPERVISOR_NAME} اپلای ${app.university} را ویرایش کرد`,
    );
    return new HttpResponse(null, { status: 204 });
  }),

  http.delete(`${API}/cases/:id/applications/:app/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const app = item.applications.find((entry) => entry.id === Number(params['app']));
    if (!app) return notFound();
    item.applications = item.applications.filter((entry) => entry !== app);
    record(item, `${SUPERVISOR_NAME} اپلای ${app.university} را حذف کرد`);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${API}/cases/:id/bot/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const { active } = (await request.json()) as { active: boolean };
    if (active && item.data.bot.problems.length > 0)
      return HttpResponse.json({ detail: 'The bot has problems to fix first.' }, { status: 409 });
    item.data.bot.active = active;
    record(item, `${SUPERVISOR_NAME} ربات ایمیل را ${active ? 'راه انداخت' : 'متوقف کرد'}`);
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/cases/:id/bot/settings/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    return HttpResponse.json(botSettingsJson(item.data.id));
  }),

  http.patch(`${API}/cases/:id/bot/settings/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const change = (await request.json()) as BotSettingsChange;
    const { limits } = botSettingsJson(item.data.id);
    const current = settingsOf(item.data.id);
    const errors: Record<string, string[]> = {};
    if (change.days?.some((day) => !limits.days.includes(day)))
      errors['days'] = [`Only these days are allowed: ${limits.days.join(', ')}.`];
    if ((change.start_hour ?? current.start_hour) >= (change.end_hour ?? current.end_hour))
      errors['end_hour'] = ['The end must come after the start.'];
    if (change.daily_max !== undefined && change.daily_max > limits.daily_max)
      errors['daily_max'] = [`At most ${String(limits.daily_max)} a day.`];
    if (change.reminder_days !== undefined && change.reminder_days < limits.min_reminder_days)
      errors['reminder_days'] = [`At least ${String(limits.min_reminder_days)} days.`];
    if (change.reminders !== undefined && change.reminders > limits.max_reminders)
      errors['reminders'] = [`At most ${String(limits.max_reminders)} reminders.`];
    if (Object.keys(errors).length) return HttpResponse.json(errors, { status: 400 });
    const { paused, ...rest } = change;
    Object.assign(current, rest);
    if (paused !== undefined) {
      current.paused = paused ? 'staff' : null;
      current.paused_at = paused ? new Date().toISOString() : null;
    }
    record(item, `${SUPERVISOR_NAME} تنظیمات ربات ایمیل را تغییر داد`);
    return HttpResponse.json(botSettingsJson(item.data.id));
  }),

  http.get(`${API}/cases/:id/professor-emails/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const page = Math.max(1, Number(new URL(request.url).searchParams.get('page')) || 1);
    const sent = item.emails.filter((email) => email.sent_at);
    return HttpResponse.json({
      count: sent.length,
      page_size: EMAILS_PAGE,
      results: sent.slice((page - 1) * EMAILS_PAGE, page * EMAILS_PAGE),
    });
  }),

  http.get(`${API}/cases/:id/activity/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const page = Math.max(1, Number(new URL(request.url).searchParams.get('page')) || 1);
    return HttpResponse.json({
      count: item.history.length,
      page_size: ACTIVITY_PAGE,
      results: item.history.slice((page - 1) * ACTIVITY_PAGE, page * ACTIVITY_PAGE),
    });
  }),

  // ── Tickets (one case's general thread and one per service, seen by staff) ──
  http.get(`${API}/cases/:id/tickets/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const team = item.data.supervisors.map((name) => ({ name, role: 'supervisor' as const }));
    const wanted = new URL(request.url).searchParams.get('thread');
    const service = item.services.find((row) => wanted === `service/${String(row.id)}`);
    const thread = service ? wanted : 'supervisor';
    const rows = service ? (serviceMessages.get(service.id) ?? []) : item.messages;
    return HttpResponse.json<TicketsOverview>({
      messages:
        wanted && thread
          ? { thread, messages: rows.slice(-MESSAGES_PAGE), has_more: rows.length > MESSAGES_PAGE }
          : null,
      threads: [
        { id: 'supervisor', department: 'supervisor', writing: null, unread: item.unread, team },
        // Django's `service_ref`: a service's thread is answered by its owner, else the supervisors.
        ...item.services.map((service) => ({
          id: `service/${String(service.id)}`,
          department: 'supervisor' as const,
          writing: null,
          service: {
            id: service.id,
            kind: service.kind,
            name: service.name,
            country: service.country,
            status: service.status,
            owner: service.owner?.name ?? null,
          },
          unread: 0,
          team: service.owner ? [{ name: service.owner.name, role: 'supervisor' as const }] : team,
        })),
      ],
      faqs: [],
    });
  }),

  http.get(`${API}/cases/:id/tickets/service/:service/messages/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    if (!item.services.some((service) => service.id === Number(params['service'])))
      return notFound();
    const messages = serviceMessages.get(Number(params['service'])) ?? [];
    return HttpResponse.json<MessagePage>({ messages, has_more: false });
  }),

  http.post(`${API}/cases/:id/tickets/service/:service/messages/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const service = item.services.find((one) => one.id === Number(params['service']));
    if (!service) return notFound();
    const raw = (await request.formData()).get('message');
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) return HttpResponse.json({ message: ['required'] }, { status: 400 });
    const message: TicketMessage = {
      id: newId(),
      mine: true,
      author: SUPERVISOR_NAME,
      role: 'supervisor',
      sent_at: new Date().toISOString(),
      text,
      priority: 1,
      attachment: null,
      seen: false,
      rating: null,
      auto: false,
    };
    serviceMessages.set(service.id, [...(serviceMessages.get(service.id) ?? []), message]);
    return HttpResponse.json(message, { status: 201 });
  }),

  http.post(
    `${API}/cases/:id/tickets/service/:service/seen/`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.get(`${API}/cases/:id/tickets/supervisor/messages/`, ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const before = Number(new URL(request.url).searchParams.get('before')) || null;
    const older =
      before === null ? item.messages : item.messages.filter((message) => message.id < before);
    const page = older.slice(-MESSAGES_PAGE);
    return HttpResponse.json<MessagePage>({ messages: page, has_more: older.length > page.length });
  }),

  http.post(`${API}/cases/:id/tickets/supervisor/messages/`, async ({ params, request }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    const form = await request.formData();
    const raw = form.get('message');
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) return HttpResponse.json({ message: ['required'] }, { status: 400 });
    const file = form.get('attachment');
    const message: TicketMessage = {
      id: newId(),
      mine: true,
      author: SUPERVISOR_NAME,
      role: 'supervisor',
      sent_at: new Date().toISOString(),
      text,
      priority: 1,
      attachment: file instanceof File ? { name: file.name, url: '/static/mock/attachment' } : null,
      seen: false,
      rating: null,
      auto: false,
    };
    item.messages.push(message);
    item.unread = 0;
    if (item.todo?.text.includes('تیکت')) item.todo = null;
    return HttpResponse.json(message, { status: 201 });
  }),

  http.post(`${API}/cases/:id/tickets/supervisor/seen/`, ({ params }) => {
    const item = caseOr404(params);
    if (item instanceof Response) return item;
    item.unread = 0;
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/tickets/`, ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const filter = new URL(request.url).searchParams.get('filter') === 'all' ? 'all' : 'waiting';
    const items: InboxItem[] = [...all.values()]
      .filter((item) => item.messages.length > 0)
      .map((item) => {
        const last = item.messages.at(-1);
        // The applicant's messages after the team's last answer.
        const lastStaff = item.messages.findLastIndex((message) => message.role !== null);
        const waitingMessages = item.messages.slice(lastStaff + 1);
        return {
          applicant: { id: item.data.id, name: item.data.name, file_number: item.data.file_number },
          last: {
            text: last?.text ?? '',
            at: last?.sent_at ?? '',
            author: last?.author ?? '',
            mine: last?.mine ?? false,
          },
          unread: item.unread,
          waiting_since: waitingMessages[0]?.sent_at ?? null,
          urgent: waitingMessages.some((message) => message.priority === 3),
          thread: 'supervisor',
        };
      })
      .sort(
        (a, b) =>
          (a.waiting_since ?? '~').localeCompare(b.waiting_since ?? '~') ||
          b.last.at.localeCompare(a.last.at),
      );
    const waiting = items.filter((item) => item.waiting_since);
    return HttpResponse.json<Inbox>({
      counts: { waiting: waiting.length, all: items.length },
      ...pageOf(request, filter === 'all' ? items : waiting, INBOX_PAGE),
    });
  }),

  // ── Reports (SV15) ──
  http.get(`${API}/reports/`, ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const period = new URL(request.url).searchParams.get('period') ?? 'month';
    return HttpResponse.json<ReportsData>(reportOf([...all.values()], period));
  }),

  http.get(`${API}/reports/export/`, ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const period = new URL(request.url).searchParams.get('period') ?? 'month';
    const report = reportOf([...all.values()], period);
    // Django answers an .xlsx; a CSV of the country table stands in for it here.
    const lines = ['country,submitted,accepted,rejected,waiting'];
    for (const row of report.countries)
      lines.push([row.country, row.submitted, row.accepted, row.rejected, row.waiting].join(','));
    return new HttpResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="report.csv"',
      },
    });
  }),

  // ── Import results from CSV (SV17) ──
  http.get(`${API}/cases/import/sample/`, () => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    return new HttpResponse(
      [
        'file,university,program,deadline,result,date',
        '1240,TU Munich,MSc Informatics,2026-12-01,accepted,2026-03-02',
        '1240,McGill University,MSc Computer Science,2026-12-15,submitted,',
      ].join('\n'),
      {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="results-sample.csv"',
        },
      },
    );
  }),

  http.post(`${API}/cases/import/preview/`, async ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return HttpResponse.json({ file: ['required'] }, { status: 400 });
    const text = await file.text();
    const preview = previewImport(all, file.name, file.size, text);
    if (!preview) return HttpResponse.json({ file: ['invalid'] }, { status: 400 });
    imports.set(preview.token, preview.rows);
    return HttpResponse.json<ImportPreview>(preview);
  }),

  http.post(`${API}/cases/import/`, async ({ request }) => {
    const all = casesOrError();
    if (all instanceof Response) return all;
    const { token } = (await request.json()) as { token: string; notify: boolean };
    const rows = imports.get(token);
    if (!rows) return HttpResponse.json({ token: ['expired'] }, { status: 400 });
    imports.delete(token);
    let applied = 0;
    for (const row of rows) {
      const item = row.applicant ? all.get(row.applicant.id) : undefined;
      if (!item || !row.new || (row.change !== 'update' && row.change !== 'add')) continue;
      const existing = item.applications.find(
        (app) => app.university.toLowerCase() === row.university.toLowerCase(),
      );
      if (existing) existing.result = row.new;
      else
        item.applications.push({
          id: newId(),
          university: row.university,
          program: row.program,
          degree: item.data.contract.degree ?? 2,
          deadline: null,
          fee: null,
          payment: null,
          result: row.new,
          approval: 'approved',
          note: null,
        });
      record(item, `${SUPERVISOR_NAME} نتیجه‌ی ${row.university} را از فایل ثبت کرد`);
      applied++;
    }
    return HttpResponse.json({ applied });
  }),
];

export function resetSupervisorMocks() {
  cases = null;
  serviceMessages.clear();
  mockKinds = null;
  movedTo.clear();
  botSettings.clear();
  imports.clear();
  mockScopes = [];
  visaResults.clear();
}
