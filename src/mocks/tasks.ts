import { http, HttpResponse } from 'msw';
import type {
  Colleague,
  MyTask,
  NewTask,
  QueueItem,
  RequestDetail,
  TaskChange,
  TaskList,
  TaskRequest,
  TasksOverview,
  TasksPanel,
} from '@/lib/tasks/api';
import { dueAtOf } from '@/lib/tasks/api';
import { forbidden, notFound, pageOf, storage } from './session';
import { reactionDetails, resetTaskReactionMocks, withReactions } from './taskReactions';
import { newId } from './sales';
import { SUPERVISOR, SUPERVISOR_NAME, addCaseTask } from './supervisor';

/**
 * Fake planned tasks endpoint (docs/backend-changes.md T1–T12, T11) for the supervisor panel:
 * follow-ups, colleagues' requests, the team queue; a task about an applicant also shows on their
 * case. The sales panel's tasks use Django's existing StaffToDo API (src/mocks/staff.ts).
 */

const TASKS = '/api/staff/v1/tasks';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
/** Today at hh:mm, or the next hour when that has passed (keeps "today" tasks in today). */
const todayAt = (hour: number) => {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  return date.getTime() > Date.now() ? date.toISOString() : later(HOUR * 2);
};

/** Django's `TASKS_PAGE` (api/staff/v1/tasks.py). */
export const TASKS_PAGE = 15;

/** The tasks page with its three lists whole: the mocks page them like Django. */
export type FullTasks = Omit<TasksOverview, 'counts'> & {
  mine: MyTask[];
  requests: TaskRequest[];
  team: QueueItem[];
};

/** `GET tasks/`: the lists' sizes, not their rows. */
export const overviewOf = ({ mine, requests, team, sent, ...rest }: FullTasks): TasksOverview => ({
  ...rest,
  sent: withReactions(sent),
  counts: { mine: mine.length, requests: requests.length, team: team.length },
});

const LISTS: readonly string[] = ['mine', 'requests', 'team'] satisfies TaskList[];

/** A date's local `YYYY-MM-DD`, as Django's `deadline`. */
const dayOf = (value: string) => {
  const date = new Date(value);
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/**
 * Follow-ups due ahead: the overview's list stops at today, so they show only with `?day=`. Two
 * the day after tomorrow, as the seller calendar's day row says (src/mocks/sales.ts).
 */
function aheadOf(tasks: FullTasks): MyTask[] {
  const first = tasks.mine[0];
  if (!first) return [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return [11, 15].map((hour, index) => ({
    ...first,
    id: 9_000 + index,
    text: index === 0 ? 'تماس دوباره درباره‌ی پیشنهاد' : 'یادآوری مدارک',
    due_at: new Date(start.getTime() + 2 * DAY + hour * HOUR).toISOString(),
    snoozed: 0,
  }));
}

/** `GET tasks/lists/<list>/?page=&day=` (404 for another list; `day`: only that day's, not the team's). */
export function taskListOf(request: Request, tasks: FullTasks, list: string) {
  if (!LISTS.includes(list)) return notFound();
  const day = new URL(request.url).searchParams.get('day');
  if (day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(day))
    return HttpResponse.json({ day: ['Date has wrong format.'] }, { status: 400 });
  if (day && list !== 'team') {
    const rows: readonly unknown[] =
      list === 'requests'
        ? withReactions(tasks.requests.filter((row) => dayOf(row.due_at) === day))
        : [...tasks.mine, ...aheadOf(tasks)].filter((row) => dayOf(row.due_at) === day);
    return HttpResponse.json(pageOf(request, rows, TASKS_PAGE));
  }
  const rows: readonly unknown[] =
    list === 'requests' ? withReactions(tasks.requests) : tasks[list as TaskList];
  return HttpResponse.json(pageOf(request, rows, TASKS_PAGE));
}

interface TasksState {
  overview: FullTasks;
  details: Map<number, RequestDetail>;
}

/** Maryam's tasks in the supervisor panel (`?panel=supervisor`): about her applicants' cases. */
function supervisorTasksState(): TasksState {
  const person = (id: number, name: string, context: string) => ({ id, name, context });
  const details: RequestDetail[] = [
    {
      id: 211,
      from: { name: 'نیما رستمی', role: 'فروش' },
      created_at: ago(5 * HOUR),
      text: 'زهرا موسوی خدمات ویزا را خرید؛ وقت سفارت را با او هماهنگ کن',
      person: { id: 1224, name: 'زهرا موسوی' },
      due_at: todayAt(17),
      status: 'sent',
      comments: 0,
      body: 'قرارداد ویزا امروز ثبت شد. لطفاً برای گرفتن وقت سفارت سوئد با او تماس بگیرید.',
      watchers: [],
      thread: [],
      reactions: [],
      people: [],
      origin: 'assigned',
      panel: 'supervisor',
      penalty: false,
    },
  ];
  return {
    overview: {
      on_time: { week: 0.92, last_week: 0.84, target: 0.9 },
      orphans: [
        { id: 1198, name: 'لیلا امینی' },
        { id: 1210, name: 'رضا حسینی' },
      ],
      mine: [
        {
          id: 111,
          text: 'فی Stanford را پرداخت کن؛ ددلاین ۵ روز دیگر است',
          due_at: ago(3 * HOUR),
          person: person(1215, 'مهسا جعفری', 'در حال اپلای · آمریکا'),
          source: 'system',
          snoozed: 0,
          step: null,
          action: 'open',
          note: '',
          suggested_next: 'رسید پرداخت را در پرونده بگذار',
          follow_up: false,
          receipt: null,
          penalty: false,
        },
        {
          id: 112,
          text: 'بررسی SOP نسخه‌ی دوم',
          due_at: ago(2 * HOUR),
          person: person(1240, 'سارا محمدی', 'در حال اپلای · کانادا، آلمان'),
          source: 'me',
          snoozed: 1,
          step: null,
          action: 'open',
          note: '',
          suggested_next: 'نظرها را برای تیم نگارش بفرست',
          follow_up: false,
          receipt: null,
          penalty: false,
        },
        {
          id: 113,
          text: 'به سؤال علی درباره‌ی گواهی موقت پاسخ بده',
          due_at: todayAt(16),
          person: person(1219, 'علی نوری', 'تکمیل مدارک · آلمان'),
          source: 'system',
          snoozed: 0,
          step: null,
          action: 'message',
          note: '',
          suggested_next: '',
          follow_up: false,
          receipt: null,
          penalty: false,
        },
      ],
      tomorrow: 4,
      done_today: 3,
      requests: details.map(
        ({ body: _body, watchers: _watchers, thread: _thread, people: _people, ...request }) =>
          request,
      ),
      team: [
        {
          id: 311,
          team: 'documents',
          automatic: true,
          text: 'ترجمه‌ی رسمی ریزنمرات دو هفته است نرسیده',
          person: { id: 1238, name: 'امیرحسین رضایی' },
          queued_at: ago(DAY),
          taken: null,
        },
      ],
      sent: [
        {
          id: 411,
          text: 'نسخه‌ی دوم SOP نگار احمدی',
          to: { team: 'writing' },
          at: ago(2 * DAY),
          due_at: later(DAY),
          timed: false,
          status: 'in_progress',
          comments: 0,
          reactions: [],
          progress: null,
        },
      ],
    },
    details: new Map(details.map((detail) => [detail.id, detail])),
  };
}

/** Amir's tasks in the HR panel (`?panel=hr`, src/mocks/hr.ts): the joining checklist's steps. */
function hrTasksState(): TasksState {
  const step = (id: number, text: string, due: string): MyTask => ({
    id,
    text,
    due_at: due,
    timed: false,
    person: null,
    source: 'system',
    snoozed: 0,
    step: null,
    action: 'open',
    note: '',
    suggested_next: '',
    follow_up: false,
    receipt: null,
    penalty: false,
  });
  return {
    overview: {
      on_time: null,
      orphans: [],
      mine: [
        step(611, 'ساخت حساب پنل و نقش‌ها · بهار نیکو', todayAt(23)),
        step(612, 'ایمیل شرکتی · بهار نیکو', todayAt(23)),
      ],
      tomorrow: 1,
      done_today: 0,
      requests: [],
      team: [],
      sent: [],
    },
    details: new Map(),
  };
}

/** Elham's tasks in the marketing panel (`?panel=marketing`, src/mocks/marketing.ts): about content. */
function marketingTasksState(): TasksState {
  const task = (id: number, text: string, due: string, source: MyTask['source']): MyTask => ({
    id,
    text,
    due_at: due,
    timed: true,
    person: null,
    source,
    snoozed: 0,
    step: null,
    action: 'open',
    note: '',
    suggested_next: '',
    follow_up: false,
    receipt: null,
    penalty: false,
  });
  return {
    overview: {
      on_time: { week: 0.86, last_week: 0.9, target: 0.9 },
      orphans: [],
      mine: [
        task(711, 'کپشن و هشتگ ریلز آلمان', todayAt(10), 'me'),
        task(712, 'متن پیامک یادآوری وبینار کانادا', todayAt(16), 'system'),
      ],
      tomorrow: 2,
      done_today: 1,
      requests: [],
      team: [],
      sent: [],
    },
    details: new Map(),
  };
}

/** Bahar, a new hire with no panel yet (`?panel=staff`, the shared page): nothing waits for her. */
function emptyTasksState(): TasksState {
  return {
    overview: {
      on_time: null,
      orphans: [],
      mine: [],
      tomorrow: 0,
      done_today: 0,
      requests: [],
      team: [],
      sent: [],
    },
    details: new Map(),
  };
}

/** The staff the colleague search finds (`GET tasks/colleagues/`), with the panels each is in. */
const COLLEAGUES: (Colleague & { panels: TasksPanel[] })[] = [
  { id: 23, name: 'علی رضایی', role: 'سوپروایزر', panels: ['supervisor', 'executive'] },
  { id: 22, name: 'الهام رضوی', role: 'سرپرست تیم نگارش', panels: ['supervisor', 'executive'] },
  { id: 7, name: 'مریم کاظمی', role: 'سوپروایزر', panels: ['supervisor', 'executive'] },
  { id: 8, name: 'نیما رستمی', role: 'فروش', panels: ['sales'] },
  { id: 9, name: 'رضا کامرانی', role: 'مدیر فروش', panels: ['sales'] },
  { id: 12, name: 'مینا صادقی', role: 'تیم مارکتینگ', panels: ['marketing'] },
  { id: 13, name: 'پویا فرهادی', role: 'تیم مارکتینگ', panels: ['marketing'] },
];

/** A penalty only on the task's own panel's people (Django `panels.penalizes`): the 400, if any. */
export function penaltyRefused(task: NewTask) {
  const people = task.assignees ?? [];
  const outside = COLLEAGUES.some(
    (person) => people.includes(person.id) && !person.panels.includes(task.panel),
  );
  return task.penalty && outside
    ? HttpResponse.json({ penalty: ['other panel'] }, { status: 400 })
    : null;
}

/**
 * `GET tasks/colleagues/?search=&panel=`: by name, up to eight (Django `ColleagueSearchView`). Anyone's
 * task goes to any panel's people, so `panel` narrows nothing.
 */
export function colleaguesFound(request: Request) {
  const query = new URL(request.url).searchParams;
  const search = (query.get('search') ?? '').trim();
  if (search.length < 2) return HttpResponse.json({ search: ['too short'] }, { status: 400 });
  return HttpResponse.json(
    COLLEAGUES.filter((person) => person.name.includes(search))
      .slice(0, 8)
      .map(({ panels: _panels, ...person }) => ({
        ...person,
        team: person.role,
        suggested: false,
      })),
  );
}

const HR_USER = 6;
const MARKETING_USER = 7;
const NEW_HIRE = 603;
/** The finance reviewer (src/mocks/finance.ts): no panel with tasks, nothing open. */
const FINANCE_USER = 8;
let hrTasks: TasksState | null = null;
let hireTasks: TasksState | null = null;
let financeTasks: TasksState | null = null;
let marketingTasks: TasksState | null = null;
let supervisorTasks: TasksState | null = null;

interface TasksContext {
  tasks: TasksState;
  /** The logged-in staff member's name (owner and author of what they create). */
  me: string;
  /** Records a task about a person on that person's page. */
  onPerson: (task: NewTask, owner: string | null) => void;
}

function tasksOrError(): TasksContext | Response {
  if (storage.get() === HR_USER) {
    hrTasks ??= hrTasksState();
    return { tasks: hrTasks, me: 'امیر عابدی', onPerson: () => undefined };
  }
  if (storage.get() === MARKETING_USER) {
    marketingTasks ??= marketingTasksState();
    return { tasks: marketingTasks, me: 'الهام نوری', onPerson: () => undefined };
  }
  if (storage.get() === NEW_HIRE) {
    hireTasks ??= emptyTasksState();
    return { tasks: hireTasks, me: 'بهار نیکو', onPerson: () => undefined };
  }
  if (storage.get() === FINANCE_USER) {
    financeTasks ??= emptyTasksState();
    return { tasks: financeTasks, me: 'فاطمه صادقی', onPerson: () => undefined };
  }
  if (storage.get() !== SUPERVISOR) return forbidden();
  supervisorTasks ??= supervisorTasksState();
  return { tasks: supervisorTasks, me: SUPERVISOR_NAME, onPerson: addCaseTask };
}

function applyChange(
  state: TasksState,
  id: number,
  change: TaskChange,
  me: string,
): Response | null {
  const { overview, details } = state;
  const task = overview.mine.find((item) => item.id === id);
  const request = overview.requests.find((item) => item.id === id);
  const queued = overview.team.find((item) => item.id === id);
  switch (change.kind) {
    case 'done': {
      if (!task) return notFound();
      if (!change.next && !change.end_reason)
        return HttpResponse.json({ next: ['required'] }, { status: 400 });
      overview.mine = overview.mine.filter((item) => item !== task);
      overview.done_today = (overview.done_today ?? 0) + 1;
      // The next step lands in my follow-ups (tomorrow's list when it is not today).
      if (change.next) {
        const due = new Date(change.next.due_at);
        if (due.toDateString() === new Date().toDateString())
          overview.mine.push({
            ...task,
            id: newId(),
            text: change.next.text,
            due_at: change.next.due_at,
            source: 'chain',
            snoozed: 0,
            step: (task.step ?? 1) + 1,
            note: change.note,
            suggested_next: '',
          });
        else overview.tomorrow += 1;
      }
      return null;
    }
    case 'claim': {
      if (!queued) return notFound();
      if (queued.taken) return HttpResponse.json({ detail: 'Already taken.' }, { status: 409 });
      // It becomes my follow-up: out of the queue.
      overview.team = overview.team.filter((item) => item !== queued);
      if (queued.person)
        overview.mine.push({
          id: newId(),
          text: queued.text,
          due_at: later(HOUR),
          person: { ...queued.person, context: '' },
          source: 'system',
          snoozed: 0,
          step: null,
          action: 'call',
          note: '',
          suggested_next: '',
          follow_up: false,
          receipt: null,
          penalty: false,
        });
      return null;
    }
    case 'status': {
      const detail = details.get(id);
      if (!request || !detail) return notFound();
      if (change.status === 'rejected' && !change.reason?.trim())
        return HttpResponse.json({ reason: ['required'] }, { status: 400 });
      request.status = change.status;
      detail.status = change.status;
      return null;
    }
    case 'comment': {
      // On a request to me, or one I sent (one conversation for all its copies).
      const detail = details.get(id);
      const sent = overview.sent.find((item) => item.id === id);
      if (!detail) return notFound();
      detail.thread.push({
        id: newId(),
        author: me,
        mine: true,
        at: new Date().toISOString(),
        text: change.text,
      });
      detail.comments += 1;
      if (request) request.comments = detail.comments;
      if (sent) sent.comments = detail.comments;
      return null;
    }
  }
}

/** A follow-up or queue task opened from its list: Django answers it like a request. */
function followUpDetail(overview: FullTasks, id: number, me: string): RequestDetail | undefined {
  const task = overview.mine.find((item) => item.id === id);
  const queued = overview.team.find((item) => item.id === id);
  const row = task ?? queued;
  if (!row) return undefined;
  return {
    id,
    from: { name: task?.source === 'me' ? me : '', role: '' },
    created_at: queued?.queued_at ?? new Date().toISOString(),
    text: row.text,
    person: row.person && { id: row.person.id, name: row.person.name },
    due_at: task?.due_at ?? new Date().toISOString(),
    status: task ? 'open' : 'queued',
    comments: 0,
    reactions: [],
    people: [],
    body: task?.note ?? '',
    kind: task ? 'mine' : 'team',
    role: task ? 'owner' : 'viewer',
    origin: task?.source === 'me' ? 'self' : 'system',
    panel: null,
    penalty: task?.penalty ?? false,
    watchers: [],
    thread: [],
  };
}

const CHANGE_KIND: Record<string, TaskChange['kind']> = {
  done: 'done',
  claim: 'claim',
  status: 'status',
  comments: 'comment',
};

/** `GET tasks/summary/`: the bell's and the dock's counts (Django `tasks_summary`). */
export function summaryOf(overview: FullTasks) {
  const now = Date.now();
  const tonight = new Date(now).setHours(23, 59, 59, 999);
  const today = [
    ...overview.mine,
    ...overview.requests.filter((task) => new Date(task.due_at).getTime() <= tonight),
  ];
  return {
    waiting: overview.mine.length + overview.requests.length,
    today: today.length,
    late: today.filter((task) => new Date(task.due_at).getTime() < now).length,
  };
}

export const taskHandlers = [
  http.get(`${TASKS}/colleagues/`, ({ request }) => colleaguesFound(request)),

  // The composer's «از تقویم» in panels with no calendar of their own: one day-only task this week.
  http.get(`${TASKS}/calendar/`, ({ request }) => {
    const from = new URL(request.url).searchParams.get('from') ?? '';
    return HttpResponse.json({
      tasks: [],
      task_rows: [
        {
          id: 9901,
          kind: 'mine',
          text: 'جمع‌بندی پرونده‌های هفته',
          due_at: `${from}T20:29:00Z`,
          timed: false,
          done: false,
          customer: null,
          name: '',
        },
      ],
    });
  }),

  http.get(`${TASKS}/summary/`, () => {
    const data = tasksOrError();
    return data instanceof Response ? data : HttpResponse.json(summaryOf(data.tasks.overview));
  }),

  http.get(`${TASKS}/`, () => {
    const data = tasksOrError();
    return data instanceof Response ? data : HttpResponse.json(overviewOf(data.tasks.overview));
  }),

  http.get(`${TASKS}/lists/:list/`, ({ params, request }) => {
    const data = tasksOrError();
    return data instanceof Response
      ? data
      : taskListOf(request, data.tasks.overview, String(params.list));
  }),

  http.get(`${TASKS}/:id/`, ({ params }) => {
    const data = tasksOrError();
    if (data instanceof Response) return data;
    const id = Number(params.id);
    const detail = data.tasks.details.get(id) ?? followUpDetail(data.tasks.overview, id, data.me);
    if (!detail) return notFound();
    data.tasks.details.set(id, detail);
    return HttpResponse.json({ ...detail, reactions: reactionDetails(id) });
  }),

  http.post(`${TASKS}/:id/:action/`, async ({ params, request }) => {
    const data = tasksOrError();
    if (data instanceof Response) return data;
    const kind = CHANGE_KIND[String(params.action)];
    if (!kind) return notFound();
    const body = (await request.json().catch(() => ({}))) as object;
    const error = applyChange(
      data.tasks,
      Number(params.id),
      { kind, ...body } as TaskChange,
      data.me,
    );
    return error ?? new HttpResponse(null, { status: 204 });
  }),

  // A task about a person (from their page), or an internal request (no person).
  http.post(`${TASKS}/`, async ({ request }) => {
    const data = tasksOrError();
    if (data instanceof Response) return data;
    const task = (await request.json()) as NewTask;
    if (!task.text.trim()) return HttpResponse.json({ text: ['required'] }, { status: 400 });
    const { overview, details } = data.tasks;
    // Colleagues or the panel's whole team: one copy each, one row for me with their progress (T13).
    const people = task.everyone
      ? COLLEAGUES.filter((person) => person.panels.includes(task.panel))
      : COLLEAGUES.filter((person) => task.assignees?.includes(person.id));
    if (task.kind === 'request' && people.length === 0)
      return HttpResponse.json({ assignee: ['required'] }, { status: 400 });
    const refused = penaltyRefused(task);
    if (refused) return refused;
    const now = new Date().toISOString();
    const id = newId();
    if (
      task.kind === 'mine' &&
      !task.user &&
      new Date(dueAtOf(task)).toDateString() === new Date().toDateString()
    )
      overview.mine.push({
        id,
        text: task.text,
        due_at: dueAtOf(task),
        timed: task.due_at !== undefined,
        person: null,
        source: 'me',
        snoozed: 0,
        step: null,
        action: 'open',
        note: '',
        suggested_next: '',
        follow_up: false,
        receipt: null,
        penalty: false,
      });
    else if (task.kind === 'mine') overview.tomorrow += 1;
    if (task.kind === 'request') {
      const status = 'sent';
      overview.sent.unshift({
        id,
        text: task.text,
        to: { name: people[0]?.name ?? '', others: people.length - 1 },
        at: now,
        due_at: dueAtOf(task),
        timed: task.due_at !== undefined,
        status,
        comments: 0,
        reactions: [],
        progress: people.length > 1 ? { done: 0, total: people.length } : null,
      });
      details.set(id, {
        id,
        from: { name: data.me, role: '' },
        created_at: now,
        text: task.text,
        person: null,
        due_at: dueAtOf(task),
        status,
        comments: 0,
        reactions: [],
        people: people.length > 1 ? people.map(({ name }) => ({ name, status })) : [],
        body: '',
        origin: 'assigned',
        panel: task.panel === 'staff' ? null : task.panel,
        penalty: task.penalty ?? false,
        watchers: [],
        thread: [],
      });
    }
    data.onPerson(task, task.kind === 'mine' ? data.me : (people[0]?.name ?? null));
    return new HttpResponse(null, { status: 201 });
  }),
];

export function resetTaskMocks() {
  supervisorTasks = null;
  hrTasks = null;
  marketingTasks = null;
  hireTasks = null;
  financeTasks = null;
  resetTaskReactionMocks();
}
