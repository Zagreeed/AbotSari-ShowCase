import {
  CheckIcon,
  FileIcon,
  ListChecksIcon,
  NotePencilIcon,
  PushPinIcon,
  TargetIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';

import { IconTile, PriceTag, Sticker } from '@/components/kit';
import { plural } from '@/lib/format';

import { catalogueQuery, createReport, pinsQuery } from './api';
import { defaultTitle } from './ReportsPage';
import { BuilderHead, BuilderTop, Cover, STEPS } from './shared';

/** Step 1, Purpose: a template, a blank report or the views pinned in Analytics, and a title. Nothing is saved until Continue. */
export function NewReport() {
  const search = useSearch({ from: '/_console/reports/new' });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const catalogue = useQuery(catalogueQuery);
  const pins = useQuery(pinsQuery);
  const [template, setTemplate] = useState<string>(search.template ?? 'exec');
  const [title, setTitle] = useState(() =>
    defaultTitle(search.template ?? 'exec'),
  );
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const picked = catalogue.data?.templates.find((t) => t.key === template);
  const pinCount = pins.data?.length ?? 0;

  const pick = (key: string) => {
    setTemplate(key);
    if (!edited)
      setTitle(
        key === 'pinned'
          ? `${defaultTitle('exec').split(' ')[0]} pinned views`
          : defaultTitle(key),
      );
  };

  const go = async () => {
    const name = title.trim();
    if (!name) {
      setProblem('Give the report a title.');
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await createReport(qc, {
      title: name,
      template: template as 'exec',
      ...(template === 'pinned'
        ? { pin_ids: pins.data?.map((p) => p.id) ?? [] }
        : {}),
    });
    setBusy(false);
    if (!result.ok) {
      setProblem(result.error.message);
      return;
    }
    void navigate({
      to: '/reports/$reportId',
      params: { reportId: String(result.data.id) },
      search: { step: template === 'pinned' ? 'content' : 'scope' },
    });
  };

  const fact =
    template === 'pinned'
      ? `From pinned views: ${plural(pinCount, 'view')} you pinned in Analytics`
      : picked
        ? `${picked.name} picked: ${plural(picked.sections.length, 'section')}`
        : 'Pick a starting point';

  return (
    <>
      <BuilderTop
        step={0}
        onLeave={() => void navigate({ to: '/reports' })}
        onNext={busy ? undefined : () => void go()}
      />
      <BuilderHead title="New report" fact={fact} crumb="New report" />
      <div className="content grid-cols-[minmax(0,1fr)_340px] items-start max-[1279px]:grid-cols-1">
        <section className="stack gap-3" aria-labelledby="pk">
          <div className="railh">
            <IconTile icon={TargetIcon} tone="o" size="sm" />
            <h2 id="pk" className="h2">
              Pick a starting point
            </h2>
            <span className="sub">You can change every section in step 3</span>
          </div>
          <div className="pgrid" role="group" aria-label="Starting point">
            {catalogue.data?.templates.map((t) => (
              <button
                key={t.key}
                type="button"
                className="card popt"
                aria-pressed={template === t.key}
                onClick={() => pick(t.key)}
              >
                <Cover template={t} big />
                <span className="po">
                  <span className="flex items-center gap-2">
                    <b>{t.name}</b>
                    {template === t.key && (
                      <PriceTag kind="ok" icon={CheckIcon}>
                        Picked
                      </PriceTag>
                    )}
                  </span>
                  <small className="sub">
                    {t.key === 'blank'
                      ? 'Only a cover. You add each section.'
                      : `For ${t.for}`}
                  </small>
                  {t.key !== 'blank' && (
                    <span className="tags">
                      <PriceTag kind="neu" icon={ListChecksIcon}>
                        {plural(t.sections.length, 'section')}
                      </PriceTag>
                      {t.landscape_pages > 0 && (
                        <PriceTag kind="neu" icon={FileIcon}>
                          {plural(t.landscape_pages, 'wide page')}
                        </PriceTag>
                      )}
                    </span>
                  )}
                </span>
              </button>
            ))}
            <button
              type="button"
              className="card popt"
              aria-pressed={template === 'pinned'}
              disabled={pinCount === 0}
              onClick={() => pick('pinned')}
            >
              <Cover template={{ icon: 'push-pin', tone: 't' }} big />
              <span className="po">
                <b>From pinned views</b>
                <small className="sub">
                  {pinCount
                    ? `Start with the ${plural(pinCount, 'view')} you pinned in Analytics`
                    : 'Press Pin to report on any Analytics chapter first'}
                </small>
                <PriceTag kind={pinCount ? 'ok' : 'neu'} icon={PushPinIcon}>
                  {pinCount} pinned
                </PriceTag>
              </span>
            </button>
          </div>
        </section>
        <aside className="card stack gap-3.5">
          <div className="dh m-0">
            <IconTile icon={NotePencilIcon} tone="a" size="sm" />
            <h2 className="h2">Name it</h2>
          </div>
          <div className="fld">
            <label htmlFor="rp-title">Report title</label>
            <input
              id="rp-title"
              aria-describedby="rp-title-h"
              className="inp"
              maxLength={120}
              value={title}
              aria-invalid={problem === 'Give the report a title.' || undefined}
              onChange={(e) => {
                setTitle(e.target.value);
                setEdited(true);
              }}
              onKeyDown={(e) => e.key === 'Enter' && void go()}
            />
            <p id="rp-title-h" className="help">
              Shown on the cover and in Recent reports.
            </p>
          </div>
          {problem && (
            <p className="ferr" role="alert">
              <WarningIcon size={16} aria-hidden="true" />
              {problem}
            </p>
          )}
          <div className="panel">
            <span className="lbl">What happens next</span>
            {STEPS.slice(1).map(([id, label, , detail], i) => (
              <div key={id} className="nx2">
                <Sticker tone="n">{i + 2}</Sticker>
                <span>
                  <b>{label}</b>
                  <small className="sub">{detail}</small>
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn pri full"
            disabled={busy}
            onClick={() => void go()}
          >
            {busy ? 'Making the draft…' : 'Continue to Scope'}
          </button>
        </aside>
      </div>
    </>
  );
}
