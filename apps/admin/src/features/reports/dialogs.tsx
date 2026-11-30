import {
  CalendarCheckIcon,
  CheckIcon,
  NotePencilIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Checkbox,
  CheckboxGroup,
  Radio,
  RadioGroup,
} from 'react-aria-components';

import { DecisionDialog, SideSheet } from '@/components/dialogs';
import { plural } from '@/lib/format';

import {
  createSchedule,
  deleteReport,
  type Report,
  type ReportSection,
  recipientsQuery,
  type SectionSpec,
} from './api';
import { readers, when } from './shared';

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
type Frequency = 'weekly' | 'monthly' | 'quarterly';

/**
 * Repeats a report: each run covers the week, month or quarter just ended and mails the picked
 * administrators a link. Their copy stays in the console; nothing is attached.
 */
export function ScheduleDialog({
  reports,
  onClose,
  onDone,
}: {
  /** One report to repeat, or several to choose from. */
  reports: Report[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const qc = useQueryClient();
  const recipients = useQuery(recipientsQuery);
  const [reportId, setReportId] = useState(reports[0]?.id ?? 0);
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('08:00');
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const everyone = recipients.data?.map((r) => String(r.id)) ?? [];
  const chosen = picked ?? everyone;
  const report = reports.find((r) => r.id === reportId);

  const save = async () => {
    if (!report || chosen.length === 0) return;
    setBusy(true);
    setProblem(null);
    const result = await createSchedule(qc, {
      report_id: report.id,
      frequency,
      day,
      time,
      recipients: chosen.map(Number),
    });
    setBusy(false);
    if (!result.ok) {
      setProblem(
        result.unknown
          ? 'No answer came back. Check Scheduled before trying again.'
          : result.error.message,
      );
      return;
    }
    onDone(`${report.title} is scheduled: ${when(result.data).toLowerCase()}.`);
    onClose();
  };

  return (
    <DecisionDialog
      open
      onClose={onClose}
      tone="ok"
      icon={<CalendarCheckIcon size={22} weight="duotone" />}
      title="Schedule this report"
      sub={
        report
          ? `${report.title}, written for ${readers(report.definition.audience)}`
          : 'Pick a report to repeat'
      }
    >
      <div className="db">
        {reports.length > 1 && (
          <label className="fld">
            <span className="lab">Report to repeat</span>
            <select
              className="inp"
              value={reportId}
              onChange={(e) => setReportId(Number(e.target.value))}
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                  {r.status === 'draft' ? ' (draft)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="fld">
          <span className="lab" id="freq-l">
            Repeat
          </span>
          <RadioGroup
            className="seg"
            orientation="horizontal"
            aria-labelledby="freq-l"
            value={frequency}
            onChange={(v) => {
              setFrequency(v as Frequency);
              setDay(1);
            }}
          >
            <Radio value="weekly">Weekly</Radio>
            <Radio value="monthly">Monthly</Radio>
            <Radio value="quarterly">Quarterly</Radio>
          </RadioGroup>
        </div>
        <div className="daypick">
          <label className="fld">
            <span className="lab">On</span>
            <select
              className="inp"
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            >
              {frequency === 'weekly'
                ? WEEKDAYS.map((w, i) => (
                    <option key={w} value={i + 1}>
                      {w}
                    </option>
                  ))
                : Array.from({ length: 28 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      Day {i + 1}
                    </option>
                  ))}
            </select>
          </label>
          <label className="fld">
            <span className="lab">At (Philippine time)</span>
            <input
              className="inp"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value || '08:00')}
            />
          </label>
        </div>
        <p className="help">
          Covers the{' '}
          {frequency === 'weekly'
            ? 'week (Monday to Sunday)'
            : frequency === 'monthly'
              ? 'month'
              : 'quarter'}{' '}
          just ended.
        </p>
        <div className="fld">
          <span className="lab" id="to-l">
            Send a link to
          </span>
          <CheckboxGroup
            aria-labelledby="to-l"
            className="cks"
            value={chosen}
            onChange={setPicked}
          >
            {recipients.data?.map((r) => (
              <Checkbox key={r.id} value={String(r.id)} className="ck">
                <span className="box" aria-hidden="true">
                  <CheckIcon size={14} weight="bold" />
                </span>
                {r.name}
              </Checkbox>
            ))}
          </CheckboxGroup>
          <p className="help">
            Administrators only. The email links to the report here; the PDF is
            never attached. Share it with partners yourself after reading it.
          </p>
        </div>
        {problem && (
          <div className="notice n-bad" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <p>{problem}</p>
            </div>
          </div>
        )}
      </div>
      <div className="df">
        <button type="button" className="btn sec" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn pri"
          disabled={busy || !report || chosen.length === 0}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Save schedule'}
        </button>
      </div>
    </DecisionDialog>
  );
}

/** Leaving the builder: drafts are already saved, so the choice is only to keep or delete it. */
export function DiscardDialog({
  report,
  onStay,
  onLeave,
}: {
  report: Report;
  onStay: () => void;
  onLeave: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    const result = await deleteReport(qc, report.id);
    setBusy(false);
    if (result.ok) onLeave();
    else setProblem(result.error.message);
  };
  return (
    <DecisionDialog
      open
      onClose={onStay}
      tone="hold"
      icon={<NotePencilIcon size={22} weight="duotone" />}
      title="Keep this draft?"
      sub={`${report.title} is at step ${report.step} of 4. It's saved as you go.`}
    >
      <div className="db">
        <p>
          Keep it and pick up where you left off, or delete it. Reports already
          made are never affected.
        </p>
        {problem && (
          <p className="ferr" role="alert">
            {problem}
          </p>
        )}
      </div>
      <div className="df">
        <button
          type="button"
          className="btn ghost text-bad"
          disabled={busy}
          onClick={() => void remove()}
        >
          <TrashIcon size={16} aria-hidden="true" />
          Delete draft
        </button>
        <span className="flex-1" />
        <button type="button" className="btn sec" onClick={onStay}>
          Stay here
        </button>
        <button type="button" className="btn pri" onClick={onLeave}>
          Keep draft and leave
        </button>
      </div>
    </DecisionDialog>
  );
}

const NOTE_MAX = { headline: 160, why: 600, recommendation: 600 } as const;

/** A section's note and layout: printed at the top of its first page, written for this reader. */
export function NoteSheet({
  section,
  spec,
  audience,
  onClose,
  onSave,
}: {
  section: ReportSection;
  spec: SectionSpec;
  audience: string;
  onClose: () => void;
  onSave: (next: ReportSection) => void;
}) {
  const [note, setNote] = useState({
    headline: section.note?.headline ?? '',
    why: section.note?.why ?? '',
    recommendation: section.note?.recommendation ?? '',
  });
  const [format, setFormat] = useState(section.format ?? 'both');
  const field = (
    key: keyof typeof note,
    label: string,
    help: string,
    area?: boolean,
  ) => {
    const Tag = area ? 'textarea' : 'input';
    return (
      <div className="fld">
        <label htmlFor={`note-${key}`}>{label}</label>
        <Tag
          id={`note-${key}`}
          aria-describedby={`note-${key}-h`}
          className={area ? 'inp ta' : 'inp'}
          maxLength={NOTE_MAX[key]}
          value={note[key]}
          onChange={(e) => setNote({ ...note, [key]: e.target.value })}
        />
        <p id={`note-${key}-h`} className="help">
          {help} {note[key].length} of {NOTE_MAX[key]} characters.
        </p>
      </div>
    );
  };
  const empty =
    !note.headline.trim() && !note.why.trim() && !note.recommendation.trim();
  return (
    <SideSheet
      open
      onClose={onClose}
      icon={<NotePencilIcon size={22} weight="duotone" />}
      title={section.label ? `${spec.title}: ${section.label}` : spec.title}
      sub={`${spec.summary}. Written for ${readers(audience)}.`}
    >
      <div className="shb">
        {field(
          'headline',
          'Headline',
          'Your words; the numbers underneath stay as measured.',
        )}
        {field('why', 'Why it matters to this reader', '', true)}
        {field('recommendation', 'Recommendation', '', true)}
        {spec.formats.length > 0 && (
          <div className="fld">
            <span className="lab" id="fmt-l">
              Show as
            </span>
            <RadioGroup
              className="seg"
              orientation="horizontal"
              aria-labelledby="fmt-l"
              value={format}
              onChange={setFormat}
            >
              <Radio value="chart">Chart</Radio>
              <Radio value="table">Table</Radio>
              <Radio value="both">Chart and table</Radio>
            </RadioGroup>
          </div>
        )}
        {section.finding_notes.length > 0 && (
          <p className="help">
            {plural(section.finding_notes.length, 'finding note')} from
            Analytics print under their findings.
          </p>
        )}
      </div>
      <div className="shf">
        {!empty && (
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              setNote({ headline: '', why: '', recommendation: '' })
            }
          >
            Clear note
          </button>
        )}
        <button type="button" className="btn sec ml-auto" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn pri"
          onClick={() =>
            onSave({
              ...section,
              format: spec.formats.length ? format : null,
              note: empty
                ? null
                : {
                    headline: note.headline.trim() || null,
                    why: note.why.trim() || null,
                    recommendation: note.recommendation.trim() || null,
                  },
            })
          }
        >
          Save note
        </button>
      </div>
    </SideSheet>
  );
}
