import {
  CaretRightIcon,
  CheckIcon,
  FileTextIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import type { ScopeParams } from '@/features/analytics/scope';

import {
  createReport,
  type NewPin,
  pinsQuery,
  pinView,
  saveReport,
} from './api';
import { pinScope } from './PinButton';
import { defaultTitle } from './ReportsPage';

const MAX = 600;

/**
 * A finding's part in reports: a note printed under it, "Add to report" (a pin with the note), and
 * "Brief area coordinators" (a new Store network report opened at Content with this finding's note).
 */
export function FindingPin({
  finding,
  title,
  params,
  onLeave,
}: {
  finding: string;
  title: string;
  params: ScopeParams;
  onLeave: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pins = useQuery(pinsQuery);
  const scope = pinScope(params);
  const pinned = pins.data?.find(
    (p) =>
      p.section === 'findings' &&
      p.finding === finding &&
      p.scope.area === scope.area,
  );
  const [note, setNote] = useState(pinned?.note?.recommendation ?? '');
  const [busy, setBusy] = useState<'pin' | 'brief' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noted = note.trim() ? { recommendation: note.trim() } : undefined;

  const pin = async () => {
    setBusy('pin');
    setError(null);
    const result = await pinView(qc, {
      section: 'findings',
      label: title,
      finding: finding as 'near_full',
      scope: scope as NewPin['scope'],
      note: noted,
    });
    setBusy(null);
    if (!result.ok) setError(result.error.message);
  };

  const brief = async () => {
    setBusy('brief');
    setError(null);
    const made = await createReport(qc, {
      title: `${defaultTitle('net')}: ${title}`.slice(0, 120),
      template: 'net',
    });
    if (!made.ok) {
      setBusy(null);
      setError(made.error.message);
      return;
    }
    const def = made.data.definition;
    const saved = await saveReport(qc, made.data.id, {
      step: 3,
      definition: {
        ...def,
        area:
          scope.level && scope.area
            ? { level: scope.level, code: scope.area }
            : def.area,
        sections: def.sections.map((s) =>
          s.key === 'findings' && noted
            ? {
                ...s,
                finding_notes: [
                  {
                    finding,
                    headline: null,
                    why: null,
                    recommendation: noted.recommendation,
                  },
                ],
              }
            : s,
        ),
      },
    });
    setBusy(null);
    if (!saved.ok) {
      setError(saved.error.message);
      return;
    }
    onLeave();
    void navigate({
      to: '/reports/$reportId',
      params: { reportId: String(made.data.id) },
      search: { step: 'content' },
    });
  };

  return (
    <div className="grid gap-2">
      <h3 className="h3">For reports</h3>
      <div className="fld">
        <label htmlFor={`fnote-${finding}`}>Your note for the report</label>
        <textarea
          id={`fnote-${finding}`}
          aria-describedby={`fnote-${finding}-h`}
          className="inp ta"
          maxLength={MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="For example: recruit 3 more stores here before December."
        />
        <p id={`fnote-${finding}-h`} className="help">
          Printed under this finding in any report you add it to. {note.length}{' '}
          of {MAX} characters.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn sec"
          disabled={busy !== null || Boolean(pinned)}
          onClick={() => void pin()}
        >
          {pinned ? (
            <CheckIcon size={16} aria-hidden="true" />
          ) : (
            <PlusIcon size={16} aria-hidden="true" />
          )}
          {pinned ? 'Pinned for reports' : 'Add to report'}
        </button>
        <button
          type="button"
          className="srow"
          disabled={busy !== null}
          onClick={() => void brief()}
        >
          <FileTextIcon size={18} aria-hidden="true" />
          <span>
            <span className="st">
              {busy === 'brief'
                ? 'Starting the report…'
                : 'Brief area coordinators'}
            </span>
            <small>Starts a Store network report with this finding</small>
          </span>
          <CaretRightIcon size={16} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p className="ferr" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
