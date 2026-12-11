import 'i18next';
import type assessments from '@/locales/fa/assessments.json';
import type voice from '@/locales/fa/voice.json';
import type account from '@/locales/fa/account.json';
import type activities from '@/locales/fa/activities.json';
import type applications from '@/locales/fa/applications.json';
import type auth from '@/locales/fa/auth.json';
import type common from '@/locales/fa/common.json';
import type booking from '@/locales/fa/booking.json';
import type consultations from '@/locales/fa/consultations.json';
import type billing from '@/locales/fa/billing.json';
import type contact from '@/locales/fa/contact.json';
import type contract from '@/locales/fa/contract.json';
import type documents from '@/locales/fa/documents.json';
import type journey from '@/locales/fa/journey.json';
import type gates from '@/locales/fa/gates.json';
import type home from '@/locales/fa/home.json';
import type services from '@/locales/fa/services.json';
import type executive from '@/locales/fa/executive.json';
import type supervisor from '@/locales/fa/supervisor.json';
import type sales from '@/locales/fa/sales.json';
import type tasks from '@/locales/fa/tasks.json';
import type tickets from '@/locales/fa/tickets.json';
import type turkey from '@/locales/fa/turkey.json';
import type writer from '@/locales/fa/writer.json';
import type assistant from '@/locales/fa/assistant.json';
import type attendance from '@/locales/fa/attendance.json';
import type finance from '@/locales/fa/finance.json';
import type hr from '@/locales/fa/hr.json';
import type marketing from '@/locales/fa/marketing.json';
import type mail from '@/locales/fa/mail.json';
import type messages from '@/locales/fa/messages.json';
import type access from '@/locales/fa/access.json';
import type notes from '@/locales/fa/notes.json';
import type leads from '@/locales/fa/leads.json';
import type pathways from '@/locales/fa/pathways.json';
import type pwa from '@/locales/fa/pwa.json';
import type telemetry from '@/locales/fa/telemetry.json';
import type writing from '@/locales/fa/writing.json';

// Persian is the source dictionary: t('...') keys are type-checked against it,
// so a typo or a key missing from fa/*.json is a compile error.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: typeof common;
      assessments: typeof assessments;
      voice: typeof voice;
      notes: typeof notes;
      leads: typeof leads;
      pathways: typeof pathways;
      pwa: typeof pwa;
      telemetry: typeof telemetry;
      auth: typeof auth;
      home: typeof home;
      applications: typeof applications;
      documents: typeof documents;
      writing: typeof writing;
      tickets: typeof tickets;
      billing: typeof billing;
      contact: typeof contact;
      contract: typeof contract;
      turkey: typeof turkey;
      journey: typeof journey;
      services: typeof services;
      consultations: typeof consultations;
      booking: typeof booking;
      account: typeof account;
      activities: typeof activities;
      gates: typeof gates;
      sales: typeof sales;
      tasks: typeof tasks;
      supervisor: typeof supervisor;
      executive: typeof executive;
      writer: typeof writer;
      assistant: typeof assistant;
      attendance: typeof attendance;
      finance: typeof finance;
      hr: typeof hr;
      marketing: typeof marketing;
      mail: typeof mail;
      messages: typeof messages;
      access: typeof access;
    };
  }
}
