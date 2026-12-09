import type { SystemTasks } from '@/features/messages/api';

/** Real rows from Django's `apply/task_catalog.py` (a few of each audience), as `/api/messages/v1/tasks/` sends them. */
export const SYSTEM_TASKS: SystemTasks = {
  revision: '2e84c042',
  version: '6d2c64fd2b82',
  pay_links: {
    kpis: [],
    rules: [],
    score_rules: 0,
    wired: false,
  },
  panels: [
    {
      id: 'sales',
      label: 'فروش',
    },
    {
      id: 'supervisor',
      label: 'سرپرستی',
    },
    {
      id: 'executive',
      label: 'اجرایی',
    },
    {
      id: 'marketing',
      label: 'مارکتینگ',
    },
    {
      id: 'hr',
      label: 'منابع انسانی',
    },
    {
      id: 'finance',
      label: 'مالی',
    },
    {
      id: 'all',
      label: 'بدون پنل (همه‌ی پنل‌ها)',
    },
    {
      id: 'applicant',
      label: 'پنل متقاضی',
    },
  ],
  penalties: [
    {
      id: 'none',
      label: 'ندارد',
    },
    {
      id: 'conditional',
      label: 'مشروط',
    },
    {
      id: 'configured',
      label: 'تنظیم‌شده',
    },
    {
      id: 'unverified',
      label: 'بررسی‌نشده',
    },
  ],
  kinds: [
    {
      id: 'event',
      label: 'با یک رویداد',
    },
    {
      id: 'recurring',
      label: 'زمان‌بندی‌شده',
    },
    {
      id: 'staff_action',
      label: 'پیامد کار کارمند',
    },
  ],
  staff: [
    {
      id: 'FIN-RECEIPT-HANDLER',
      audience: 'staff',
      area: 'مالی',
      panel: 'sales',
      title: 'بررسی رسید کارت‌به‌کارت (فروشنده‌ی مسئول)',
      kind: 'event',
      trigger:
        'مشتری یا فروشنده رسید کارت‌به‌کارت پرداختی را بارگذاری می‌کند (پرداخت به وضعیت «منتظر بررسی رسید» می‌رود).',
      prerequisites: 'پرداخت فروشنده‌ی مسئول (handler) دارد و قسط پرونده (application_pp) نیست.',
      assignee: 'فروشنده‌ی مسئول همان پرداخت (صاحب تسک).',
      deadline: '۳ ساعت بعد از بارگذاری رسید',
      penalty: 'conditional',
      penalty_note:
        'جریمه‌ی خود تسک: ندارد (penalty خالی). دیر شدنش برای صاحب تسک در شاخص‌های «کارهای دیرشده» (tasks.late) و «کارهای انجام‌شده سر وقت» (tasks.on_time_percent) شمرده می‌شود؛ پول فقط وقتی کم می‌شود که چنین شاخصی برای آن فرد با قانون تنبیه (منابع انسانی ← پاداش و تنبیه) تعریف شده باشد.',
      sources: [
        {
          name: 'finance.receipt_tasks.open_receipt_task',
          ref: 'finance/receipt_tasks.py:35',
        },
      ],
      callers: [
        {
          name: 'finance.signals.send_payment_signals',
          ref: 'finance/signals.py:30',
        },
        {
          name: 'finance.receipts.submit',
          ref: 'finance/receipts.py:183',
        },
      ],
      activation: '',
      dedupe: 'receipt:<شناسه‌ی پرداخت> (بارگذاری دوباره همان تسک را باز می‌کند)',
      schedule: '',
      text: 'رسید پرداخت آپلود شد. لطفاً هرچه زودتر آن را بررسی و تأیید یا رد کنید. + لینک پرداخت',
      notes: 'با خروج پرداخت از «منتظر بررسی رسید» بسته می‌شود.',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'finance.receipt_tasks.HANDLER_HOURS',
          value: '۳',
        },
      ],
      schedule_entry: '',
      panel_label: 'فروش',
      penalty_label: 'مشروط',
      kind_label: 'با یک رویداد',
    },
    {
      id: 'FIN-RECEIPT-TEAM',
      audience: 'staff',
      area: 'مالی',
      panel: 'sales',
      title: 'بررسی رسید کارت‌به‌کارت (تیم فروش)',
      kind: 'event',
      trigger:
        'مشتری یا فروشنده رسید کارت‌به‌کارت پرداختی را بارگذاری می‌کند (پرداخت به وضعیت «منتظر بررسی رسید» می‌رود).',
      prerequisites: 'پرداخت فروشنده‌ی مسئول ندارد و قسط پرونده نیست.',
      assignee: 'تسک تیمی فروش: همه‌ی کارکنان فعال تیم فروش، بدون صاحب.',
      deadline: '۱۲ ساعت بعد از بارگذاری رسید',
      penalty: 'none',
      penalty_note: 'تسک صاحب (owner) ندارد، پس در شاخص کار هیچ‌کس شمرده نمی‌شود و جریمه‌ای ندارد.',
      sources: [
        {
          name: 'finance.receipt_tasks.open_receipt_task',
          ref: 'finance/receipt_tasks.py:35',
        },
      ],
      callers: [
        {
          name: 'finance.signals.send_payment_signals',
          ref: 'finance/signals.py:30',
        },
        {
          name: 'finance.receipts.submit',
          ref: 'finance/receipts.py:183',
        },
      ],
      activation: '',
      dedupe: 'receipt:<شناسه‌ی پرداخت>',
      schedule: '',
      text: '',
      notes: '',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'finance.receipt_tasks.TEAM_HOURS',
          value: '۱۲',
        },
      ],
      schedule_entry: '',
      panel_label: 'فروش',
      penalty_label: 'ندارد',
      kind_label: 'با یک رویداد',
    },
    {
      id: 'APPLY-CONTACT',
      audience: 'staff',
      area: 'پرونده',
      panel: 'all',
      title: 'تماس با متقاضی تازه',
      kind: 'event',
      trigger:
        'پرونده‌ی تازه با کاربر ساخته می‌شود یا کاربر پرونده عوض می‌شود؛ افزودن سرپرست یا عوض شدن مشاور مهلت را از نو می‌گذارد و تسک را دوباره باز می‌کند.',
      prerequisites: 'پرونده کاربر دارد.',
      assignee: 'مشاور پرونده و سرپرست‌های آن (همه بدون صاحب).',
      deadline: '۲ روز بعد از ساختن پرونده یا افزودن سرپرست (تاریخ، بدون ساعت)',
      penalty: 'none',
      penalty_note: 'تسک صاحب (owner) ندارد، پس در شاخص کار هیچ‌کس شمرده نمی‌شود و جریمه‌ای ندارد.',
      sources: [
        {
          name: 'apply.models.Applicant.save',
          ref: 'apply/models.py:1659',
        },
      ],
      callers: [
        {
          name: 'apply.signals.applicant_contact_supervisors_todo',
          ref: 'apply/signals.py:152',
        },
      ],
      activation: '',
      dedupe: 'یکی برای هر پرونده (contact_todo)؛ عوض شدن کاربر، قبلی را پاک می‌کند.',
      schedule: '',
      text: 'متقاضی «…» با کد «…» به لیست پرونده‌های شما اضافه شد. لطفا تا ۴۸ ساعت‌ آینده با متقاضی جدید تماس بگیرید.',
      notes:
        'پنل ندارد (در همه‌ی پنل‌ها دیده می‌شود)، صاحب و نوع (kind) هم ندارد؛ مهلت به‌صورت تاریخ بدون ساعت ذخیره می‌شود. متن «۴۸ ساعت» در کد ثابت است و با تنظیم مهلت عوض نمی‌شود. با تماس یا پیام سرپرست خودکار بسته می‌شود.',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'settings.APPLICANT_CONTACT_TODO_DEADLINE',
          value: '۲ روز',
        },
      ],
      schedule_entry: '',
      panel_label: 'بدون پنل (همه‌ی پنل‌ها)',
      penalty_label: 'ندارد',
      kind_label: 'با یک رویداد',
    },
    {
      id: 'FOLLOWUP-NO-ANSWER',
      audience: 'staff',
      area: 'پیگیری خودکار',
      panel: 'sales',
      title: 'تماس دوباره بعد از تماس بی‌پاسخ',
      kind: 'recurring',
      trigger: 'هر ساعت: تماس بی‌پاسخ ثبت‌شده در ۷ روز گذشته.',
      prerequisites:
        'مشتری پیگیری باز یا مشاوره‌ی پرداخت‌شده‌ی پیش رو ندارد؛ در هر اجرا یکی برای هر مشتری.',
      assignee: 'اولین کارمند فعال آن تماس (صاحب تسک).',
      deadline: 'فردا ساعت ۲۳:۵۹',
      penalty: 'conditional',
      penalty_note:
        'جریمه‌ی خود تسک: ندارد (penalty خالی). دیر شدنش برای صاحب تسک در شاخص‌های «کارهای دیرشده» (tasks.late) و «کارهای انجام‌شده سر وقت» (tasks.on_time_percent) شمرده می‌شود؛ پول فقط وقتی کم می‌شود که چنین شاخصی برای آن فرد با قانون تنبیه (منابع انسانی ← پاداش و تنبیه) تعریف شده باشد.',
      sources: [
        {
          name: 'apply.followups.create_automatic_followups',
          ref: 'apply/followups.py:152',
        },
        {
          name: 'apply.followups.unanswered_calls',
          ref: 'apply/followups.py:53',
        },
      ],
      callers: [],
      activation: '',
      dedupe: 'no_answer:<شناسه‌ی تماس>',
      schedule: 'هر ساعت، دقیقه‌ی ۱۷',
      text: 'تماس دوباره با … (تماس قبلی بی‌پاسخ ماند)',
      notes: 'بدون پیامک و اعلان ساخته می‌شود.',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'apply.followups.LOOKBACK',
          value: '۷ روز',
        },
      ],
      schedule_entry: 'automatic-followups → apply.tasks.create_automatic_followups',
      panel_label: 'فروش',
      penalty_label: 'مشروط',
      kind_label: 'زمان‌بندی‌شده',
    },
    {
      id: 'MKT-STAGE',
      audience: 'staff',
      area: 'مارکتینگ',
      panel: 'marketing',
      title: 'کار مرحله‌ی بورد محتوا',
      kind: 'event',
      trigger:
        'کارت محتوا ساخته می‌شود، به مرحله‌ی دیگری می‌رود (دستی یا با بستن کار مرحله‌ی قبل)، برمی‌گردد، مسئول می‌گیرد، یا مرحله‌اش حذف می‌شود.',
      prerequisites: 'مرحله متن کار (task_text) دارد و صاحبی پیدا می‌شود.',
      assignee:
        'مسئول مرحله اگر فعال است؛ در مرحله‌ی فقط‌مدیر اولین دارنده‌ی «مدیریت مارکتینگ» یا صاحب کارت؛ وگرنه صاحب کارت.',
      deadline:
        'امروز + روزهای مرحله (task_days، پیش‌فرض‌ها: برنامه‌ریزی: ۱ روز، در حال تولید: ۲ روز، بازبینی مدیر: ۱ روز، آماده‌ی انتشار: ۰ روز)؛ نه دیرتر از روز انتشار کارت.',
      penalty: 'conditional',
      penalty_note:
        'جریمه‌ی خود تسک: ندارد (penalty خالی). دیر شدنش برای صاحب تسک در شاخص‌های «کارهای دیرشده» (tasks.late) و «کارهای انجام‌شده سر وقت» (tasks.on_time_percent) شمرده می‌شود؛ پول فقط وقتی کم می‌شود که چنین شاخصی برای آن فرد با قانون تنبیه (منابع انسانی ← پاداش و تنبیه) تعریف شده باشد.',
      sources: [
        {
          name: 'marketing.board.open_step',
          ref: 'marketing/board.py:123',
        },
      ],
      callers: [
        {
          name: 'marketing.board.create_card',
          ref: 'marketing/board.py:155',
        },
        {
          name: 'marketing.board.move',
          ref: 'marketing/board.py:167',
        },
        {
          name: 'marketing.board.send_back',
          ref: 'marketing/board.py:190',
        },
        {
          name: 'marketing.board.set_owner',
          ref: 'marketing/board.py:206',
        },
        {
          name: 'marketing.board.task_closed',
          ref: 'marketing/board.py:233',
        },
        {
          name: 'marketing.signals.move_its_card',
          ref: 'marketing/signals.py:6',
        },
      ],
      activation: 'روزها و متن هر مرحله را مدیر مارکتینگ در پنل تنظیم می‌کند.',
      dedupe: 'یکی برای هر کارت (Card.todo).',
      schedule: '',
      text: '',
      notes: '',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'marketing.board.DEFAULT_STAGES',
          value:
            'برنامه‌ریزی: ۱ روز، در حال تولید: ۲ روز، بازبینی مدیر: ۱ روز، آماده‌ی انتشار: ۰ روز',
        },
      ],
      schedule_entry: '',
      panel_label: 'مارکتینگ',
      penalty_label: 'مشروط',
      kind_label: 'با یک رویداد',
    },
    {
      id: 'HR-ATTENDANCE-SILENT',
      audience: 'staff',
      area: 'حضور و غیاب',
      panel: 'hr',
      title: 'قطع دستگاه حضور و غیاب',
      kind: 'recurring',
      trigger: 'هر ۱۵ دقیقه: دستگاه فعال بیش از ۳۰ دقیقه چیزی نفرستاده است.',
      prerequisites: 'ساعت کاری دفتر (از نیم ساعت بعد از باز شدن تا بسته شدن).',
      assignee: 'دارندگان «مدیریت حضور و غیاب»، بدون صاحب.',
      deadline: '۱ ساعت بعد',
      penalty: 'none',
      penalty_note: 'تسک صاحب (owner) ندارد، پس در شاخص کار هیچ‌کس شمرده نمی‌شود و جریمه‌ای ندارد.',
      sources: [
        {
          name: 'attendance.alerts.check_silence',
          ref: 'attendance/alerts.py:52',
        },
      ],
      callers: [
        {
          name: 'attendance.tasks.check_device_silence',
          ref: 'attendance/tasks.py:5',
        },
      ],
      activation: '',
      dedupe: 'attendance-silent:<دستگاه>:<آخرین تماس> (بسته‌شده بسته می‌ماند)',
      schedule: 'هر ۱۵ دقیقه',
      text: '',
      notes: 'با وصل شدن دوباره‌ی دستگاه خودکار بسته می‌شود.',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'attendance.alerts.SILENT_AFTER',
          value: '۳۰ دقیقه',
        },
      ],
      schedule_entry: 'attendance-device-silence → attendance.tasks.check_device_silence',
      panel_label: 'منابع انسانی',
      penalty_label: 'ندارد',
      kind_label: 'زمان‌بندی‌شده',
    },
    {
      id: 'EXEC-SERVICE-OWNERS',
      audience: 'staff',
      area: 'اجرا',
      panel: 'executive',
      title: 'انتخاب مسئول خدمت‌های پرونده',
      kind: 'event',
      trigger:
        'قرارداد ذخیره می‌شود، کشورهای مقصد یا سرپرست‌های پرونده عوض می‌شوند، یا پرونده ساخته می‌شود، و خدمتی بی‌مسئول می‌ماند؛ همچنین برگرداندن انتخاب مسئول‌ها.',
      prerequisites: 'خدمت باز بی‌مسئول؛ اگر فقط مسئول برداشته شده و تسکی باز است، نه.',
      assignee:
        'سرگروه‌های فعال آن حوزه؛ وگرنه دارندگان «تعیین سرپرست»؛ وگرنه سوپریوزرها (یک نسخه برای هر نفر).',
      deadline: 'همان روز',
      penalty: 'conditional',
      penalty_note:
        'جریمه‌ی خود تسک: ندارد (penalty خالی). دیر شدنش برای صاحب تسک در شاخص‌های «کارهای دیرشده» (tasks.late) و «کارهای انجام‌شده سر وقت» (tasks.on_time_percent) شمرده می‌شود؛ پول فقط وقتی کم می‌شود که چنین شاخصی برای آن فرد با قانون تنبیه (منابع انسانی ← پاداش و تنبیه) تعریف شده باشد.',
      sources: [
        {
          name: 'client_services.asks.ask_for_owners',
          ref: 'client_services/asks.py:44',
        },
      ],
      callers: [
        {
          name: 'client_services.sync.sync_applicant',
          ref: 'client_services/sync.py:120',
        },
        {
          name: 'client_services.sync.sync_soon',
          ref: 'client_services/sync.py:229',
        },
        {
          name: 'api.supervisor.v1.services.ServiceOwnersUndoView',
          ref: 'api/supervisor/v1/services.py:377',
        },
      ],
      activation: 'SCORIZE_CLIENT_SERVICES=1 (برگرداندن انتخاب بدون این شرط).',
      dedupe: 'client-services-owner-<پرونده>-<خدمت>',
      schedule: '',
      text: '',
      notes: '',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [],
      schedule_entry: '',
      panel_label: 'اجرایی',
      penalty_label: 'مشروط',
      kind_label: 'با یک رویداد',
    },
  ],
  applicant: [
    {
      id: 'ACT-RECEIPT-DECLINED',
      audience: 'applicant',
      area: 'پرداخت',
      panel: 'applicant',
      title: 'رسید رد شد',
      kind: 'event',
      trigger: 'رسید پرداخت رد می‌شود.',
      prerequisites: '—',
      assignee: 'پرداخت‌کننده.',
      deadline: 'ندارد',
      penalty: 'none',
      penalty_note: 'تسک متقاضی است؛ به شاخص یا حقوق کارکنان وصل نیست.',
      sources: [
        {
          name: 'activity.signals.declined_receipt_activity',
          ref: 'activity/signals.py:45',
        },
      ],
      callers: [],
      activation: '',
      dedupe: 'payment-declined:<شناسه>',
      schedule: '',
      text: '',
      notes: 'فوری و لازم.',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [],
      schedule_entry: '',
      panel_label: 'پنل متقاضی',
      penalty_label: 'ندارد',
      kind_label: 'با یک رویداد',
    },
    {
      id: 'ACT-SESSION-SURVEY',
      audience: 'applicant',
      area: 'مشاوره',
      panel: 'applicant',
      title: 'نظرسنجی جلسه‌ی مشاوره',
      kind: 'recurring',
      trigger: 'هر ۱۵ دقیقه: ۱ ساعت بعد از پایان جلسه‌ی پرداخت‌شده بدون نظر.',
      prerequisites: 'جلسه در ۷ روز گذشته بوده است.',
      assignee: 'رزروکننده.',
      deadline: '۷ روز بعد از پایان جلسه',
      penalty: 'none',
      penalty_note: 'تسک متقاضی است؛ به شاخص یا حقوق کارکنان وصل نیست.',
      sources: [
        {
          name: 'activity.asks.session_survey',
          ref: 'activity/asks.py:106',
        },
      ],
      callers: [
        {
          name: 'activity.tasks.timed_activities',
          ref: 'activity/tasks.py:49',
        },
      ],
      activation: '',
      dedupe: 'consultation-survey:<رزرو> (یک بار)',
      schedule: 'هر ۱۵ دقیقه',
      text: '',
      notes: '',
      review: 'در انتظار بررسی مالک',
      deadline_settings: [
        {
          name: 'activity.asks.SURVEY_AFTER',
          value: '۱ ساعت',
        },
        {
          name: 'activity.asks.SURVEY_FOR',
          value: '۷ روز',
        },
      ],
      schedule_entry: 'timed-activities → activity.tasks.timed_activities',
      panel_label: 'پنل متقاضی',
      penalty_label: 'ندارد',
      kind_label: 'زمان‌بندی‌شده',
    },
  ],
};
