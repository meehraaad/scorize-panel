import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { SectionCard } from '@/components/ui/SectionCard';
import { personQuery } from '@/lib/access/people';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import type { StaffFile } from '../api';
import { CONTRACT_TONE, dayOf, maskIban } from '../format';
import { useAnswerText } from '../onboarding/answerText';
import { EMPTY_ANSWERS, type FieldKey } from '../onboarding/fields';
import { planPath } from '../paths';
import { Facts } from './Facts';
import { MoveCard } from './MoveCard';

/** What an approved form added to the file, apart from the bank and the emergency contact. */
const PERSONAL: readonly FieldKey[] = [
  'preferred_name',
  'first_name_en',
  'last_name_en',
  'gender',
  'id_issue_place',
  'education',
  'field_of_study',
  'university',
  'military_status',
];

/**
 * HR's «پرونده» (canvas StaffFile): personal details with an «افزودن» on each empty one, the
 * documents every file keeps (in or missing), the bank and emergency contact (the IBAN masked),
 * work contact, contracts and pay; beside them the joining checklist and a summary of access.
 */
export function FileDetails({
  file,
  onEdit,
  onDocument,
  onContract,
  onSalary,
  onAccess,
  onPay,
}: {
  file: StaffFile;
  onEdit: () => void;
  /** Upload a document (of a slot's type, or by a kept document's name before its type exists). */
  onDocument: (slot?: { type: number | null; name: string }) => void;
  onContract: () => void;
  onSalary: () => void;
  /** The access part, when the viewer may change access; else no summary. */
  onAccess: (() => void) | null;
  /** The pay tab, for pay's key. */
  onPay: (() => void) | null;
}) {
  const entry = file.moves.find((move) => move.kind === 'entry');
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <PersonalCard file={file} onEdit={onEdit} />
          <DocumentsCard file={file} onDocument={onDocument} />
          <BankCard file={file} />
        </div>
        <div className="flex flex-col gap-4 lg:gap-5">
          {entry && <MoveCard move={entry} />}
          {onAccess && <AccessSummary file={file} onOpen={onAccess} />}
          <WorkContact file={file} onEdit={onEdit} />
        </div>
      </div>
      {file.personal && <MoreCard personal={file.personal} />}
      <WorkCards file={file} onContract={onContract} onSalary={onSalary} onPay={onPay} />
    </div>
  );
}

/** An empty detail: «خالی است · افزودن», which opens the details dialog. */
function Empty({ onEdit }: { onEdit: () => void }) {
  const { t } = useTranslation('hr');
  return (
    <span className="text-text-2">
      {t('file.empty')}
      {' · '}
      <button
        type="button"
        onClick={onEdit}
        className="min-h-6 font-semibold text-primary-text hover:underline"
      >
        {t('file.add')}
      </button>
    </span>
  );
}

function PersonalCard({ file, onEdit }: { file: StaffFile; onEdit: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { info } = file;
  const or = (value: ReactNode) => value || <Empty onEdit={onEdit} />;
  const latin = (value: string | null) => (value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '');
  return (
    <SectionCard id="hr-person" title={t('person.personal')}>
      <Facts
        label={t('person.personal')}
        rows={[
          [t('info.full_name'), or(info.full_name)],
          [t('info.fathers_name'), or(info.fathers_name)],
          [t('info.national_code'), or(latin(info.national_code))],
          [t('info.id_number'), or(latin(info.id_number))],
          [t('info.birth_date'), or(info.birth_date ? f.date(dayOf(info.birth_date)) : '')],
          [t('info.birth_place'), or(info.birth_place)],
          [
            t('info.marital_status'),
            or(info.marital_status && t(`marital.${info.marital_status}`)),
          ],
          [
            t('info.number_of_children'),
            or(info.number_of_children !== null ? f.number(info.number_of_children) : ''),
          ],
          [t('info.address'), or(info.address)],
        ]}
      />
    </SectionCard>
  );
}

/** Each document every file keeps, in or missing, then any other uploaded one. */
function DocumentsCard({
  file,
  onDocument,
}: {
  file: StaffFile;
  onDocument: (slot?: { type: number | null; name: string }) => void;
}) {
  const { t } = useTranslation('hr');
  const expected = file.expected_documents ?? [];
  const slotTypes = new Set(expected.map((slot) => slot.type).filter((id) => id !== null));
  const latest = (type: number | null) =>
    type === null ? undefined : file.documents.find((document) => document.type.id === type);
  const others = file.documents.filter((document) => !slotTypes.has(document.type.id));
  const row =
    'flex min-h-12 items-center gap-3 border-t border-hair px-5 py-2 first:border-t-0 lg:px-8';
  const openLink = (url: string | null) => {
    const href = safeHref(url);
    return href ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="min-h-11 content-center text-sm font-semibold text-primary-text"
      >
        {t('person.open')}
      </a>
    ) : null;
  };
  return (
    <SectionCard
      id="hr-documents"
      title={t('person.documents')}
      end={
        <Button variant="outline" onClick={() => onDocument()}>
          <Icon name="upload" size={16} />
          {t('person.addDocument')}
        </Button>
      }
    >
      {expected.length === 0 && file.documents.length === 0 ? (
        <EmptyState variant="inset">{t('person.noDocuments')}</EmptyState>
      ) : (
        <ul aria-label={t('person.documents')} className="m-0 list-none p-0 pb-3">
          {expected.map((slot) => {
            const document = latest(slot.type);
            return (
              <li key={slot.name} className={row}>
                <Icon
                  name={slot.uploaded ? 'fileCheck' : 'document'}
                  size={18}
                  className={slot.uploaded ? 'text-good' : 'text-text-3'}
                />
                <span className="flex-1 font-medium">{slot.name}</span>
                {slot.uploaded ? (
                  <>
                    <span className="flex items-center gap-1 text-small text-good">
                      <Icon name="check" size={14} />
                      {t('file.uploaded')}
                    </span>
                    {document && openLink(document.url)}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDocument(slot)}
                    className="min-h-11 rounded-full px-3 text-sm font-semibold text-primary-text hover:bg-tint"
                  >
                    {t('file.upload')}
                  </button>
                )}
              </li>
            );
          })}
          {others.map((document) => (
            <li key={document.id} className={row}>
              <Icon name="document" size={18} className="text-text-2" />
              <span className="flex-1 font-medium">{document.type.name}</span>
              {openLink(document.url)}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** «حساب بانکی و تماس اضطراری», from the approved new-hire form; the IBAN masked. */
function BankCard({ file }: { file: StaffFile }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const personal = file.personal;
  return (
    <SectionCard id="hr-bank" title={t('file.bank')}>
      {personal ? (
        <Facts
          label={t('file.bank')}
          rows={[
            [t('file.iban'), personal.iban ? <bdi dir="ltr">{maskIban(personal.iban)}</bdi> : ''],
            [t('onboarding.field.bank_name'), personal.bank_name],
            [
              t('file.emergency'),
              [personal.emergency_name, personal.emergency_relation].filter(Boolean).join(' · '),
            ],
            [
              t('file.emergencyPhone'),
              personal.emergency_phone ? (
                <bdi dir="ltr">{f.digits(personal.emergency_phone)}</bdi>
              ) : (
                ''
              ),
            ],
          ]}
        />
      ) : (
        <EmptyState variant="inset">{t('file.noBank')}</EmptyState>
      )}
    </SectionCard>
  );
}

/** The rest of what the approved form added (names in English, education, military service…). */
function MoreCard({ personal }: { personal: NonNullable<StaffFile['personal']> }) {
  const { t } = useTranslation('hr');
  const text = useAnswerText();
  const answers = { ...EMPTY_ANSWERS, ...personal };
  return (
    <SectionCard id="hr-personal-more" title={t('onboarding.personal')}>
      <Facts
        label={t('onboarding.personal')}
        rows={PERSONAL.map((key) => [t(`onboarding.field.${key}`), text(key, answers)])}
      />
    </SectionCard>
  );
}

/** A line on access: their team and how many sections and keys of their own; opens the part. */
function AccessSummary({ file, onOpen }: { file: StaffFile; onOpen: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const person = useQuery(personQuery(file.user)).data;
  return (
    <SectionCard id="hr-access" title={t('person.part.access')}>
      <button
        type="button"
        onClick={onOpen}
        className="mx-3 mb-3 flex min-h-12 items-center gap-3 rounded-xl px-2 text-start hover:bg-canvas lg:mx-5"
      >
        <Icon name="shield" size={18} className="text-primary-text" />
        <span className="flex-1 text-[15px] font-medium">
          {person
            ? [
                person.team ?? t('file.noTeam'),
                t('file.sections', { n: f.number(person.sections?.length ?? 0) }),
              ].join(' · ')
            : t('loading')}
        </span>
        {person && (
          <span className="text-small text-text-2">
            {t('file.keys', { n: f.number(person.keys.length) })}
          </span>
        )}
        <Icon name="chevronStart" size={16} className="text-text-2" />
      </button>
    </SectionCard>
  );
}

function WorkContact({ file, onEdit }: { file: StaffFile; onEdit: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { info } = file;
  const latin = (value: string | null) =>
    value ? <bdi dir="ltr">{f.digits(value)}</bdi> : <Empty onEdit={onEdit} />;
  return (
    <SectionCard id="hr-contact" title={t('person.workContact')}>
      <Facts
        label={t('person.workContact')}
        rows={[
          [t('info.phone_number'), latin(info.phone_number)],
          [t('info.work_email'), latin(info.work_email)],
          [t('info.internal_email'), latin(info.internal_email)],
          [t('info.office_extension'), latin(info.office_extension)],
          [t('info.mobile_extension'), latin(info.mobile_extension)],
          [t('person.personnelCode'), latin(file.personnel_code)],
          [t('person.entryDate'), file.entry_date ? f.date(dayOf(file.entry_date)) : ''],
          [
            t('person.devices'),
            file.devices.length > 0 ? (
              f.list(file.devices.map((number) => f.number(number)))
            ) : (
              <span className="text-warn">{t('staff.noDevice')}</span>
            ),
          ],
        ]}
      />
    </SectionCard>
  );
}

/** Contracts and pay: the contract in force first, the salary and its history. */
function WorkCards({
  file,
  onContract,
  onSalary,
  onPay,
}: {
  file: StaffFile;
  onContract: () => void;
  onSalary: () => void;
  onPay: (() => void) | null;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <SectionCard
        id="hr-contracts"
        title={t('person.contracts')}
        end={
          <Button variant="outline" onClick={onContract}>
            <Icon name="plus" size={16} />
            {t('person.addContract')}
          </Button>
        }
      >
        {file.contracts.length === 0 ? (
          <EmptyState variant="inset">{t('person.noContracts')}</EmptyState>
        ) : (
          <ul className="m-0 list-none p-0 pb-3">
            {file.contracts.map((contract, index) => {
              const href = safeHref(contract.file);
              return (
                <li
                  key={contract.id}
                  className="flex flex-wrap items-center gap-3 border-t border-hair px-5 py-2.5 first:border-t-0 lg:px-8"
                >
                  <Chip tone={CONTRACT_TONE[contract.kind]} small>
                    {t(`contract.${contract.kind}`)}
                  </Chip>
                  <span className="flex-1 text-[15px]">
                    {contract.end
                      ? t('person.range', {
                          from: f.date(dayOf(contract.start)),
                          to: f.date(dayOf(contract.end)),
                        })
                      : t('person.from', { from: f.date(dayOf(contract.start)) })}
                    {contract.note && (
                      <span className="block text-xs text-text-2">{contract.note}</span>
                    )}
                  </span>
                  {index === 0 && (
                    <Chip tone="good" small>
                      {t('person.inForce')}
                    </Chip>
                  )}
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-primary-text"
                    >
                      {t('person.open')}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
      <SectionCard
        id="hr-pay"
        title={t('person.pay')}
        end={
          <Button variant="outline" onClick={onSalary}>
            <Icon name="pen" size={16} />
            {t('person.changeSalary')}
          </Button>
        }
      >
        <Facts
          label={t('person.pay')}
          rows={[
            [t('person.salary'), file.pay.salary !== null ? toman(file.pay.salary) : ''],
            [
              t('file.official'),
              file.pay.official_salary !== null
                ? toman(file.pay.official_salary)
                : t('file.allOfIt'),
            ],
            [t('person.insurance'), t(file.pay.has_insurance ? 'yes' : 'no')],
            [t('person.commission'), file.pay.commission],
          ]}
        />
        {file.pay.changes.length > 0 && (
          <ul aria-label={t('person.salaryHistory')} className="m-0 list-none p-0 pb-3">
            {file.pay.changes.map((change) => (
              <li
                key={change.id}
                className="flex flex-wrap items-center gap-3 border-t border-hair px-5 py-2 lg:px-8"
              >
                <span className="font-semibold">{toman(change.amount)}</span>
                <span className="flex-1 text-sm text-text-2">
                  {[
                    t('person.effective', { day: f.date(dayOf(change.effective)) }),
                    change.by,
                    change.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 flex flex-wrap gap-x-5 border-t border-hair px-5 py-2 text-[14px] lg:px-8">
          <Link
            className="min-h-11 content-center font-semibold text-primary-text"
            to={planPath(`person:${String(file.id)}`)}
          >
            {t('person.ownRule')}
          </Link>
          {onPay && (
            <button
              type="button"
              onClick={onPay}
              className="min-h-11 content-center font-semibold text-primary-text"
            >
              {t('file.payTab')}
            </button>
          )}
        </p>
      </SectionCard>
    </div>
  );
}
