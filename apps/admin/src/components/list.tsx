import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DownloadSimpleIcon,
  MagnifyingGlassIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';

import { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/format';

import type { Tone } from './kit';

export type FilterTag<T extends string> = {
  id: T;
  label: string;
  icon: Icon;
  tone: Tone;
  count: number | undefined;
};

/** The row of filter tiles under the tarp: one picked at a time, each with its count. */
export function FilterTags<T extends string>({
  tags,
  value,
  onChange,
  label,
}: {
  tags: FilterTag<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="ftags" role="group" aria-label={label}>
      {tags.map(({ id, label: name, icon: TagIcon, tone, count }) => (
        <button
          key={id}
          type="button"
          className={cx('ftag', `ft-${tone}`, value === id && 'on')}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          <span className={cx('itl sm', `itl-${tone}`)} aria-hidden="true">
            <TagIcon size={16} weight="duotone" />
          </span>
          <span className="ftx">
            <b>{count === undefined ? '–' : formatCount(count)}</b>
            <small>{name}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/** A search box that settles for a moment before it changes the URL, so each keystroke isn't a request. */
export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string | undefined;
  onChange: (q: string | undefined) => void;
  placeholder: string;
  label: string;
}) {
  const [text, setText] = useState(value ?? '');
  // The URL moved on its own (a filter reset, Back): show what it now says.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value ?? '');
  }
  useEffect(() => {
    const next = text.trim() || undefined;
    if (next === value) return;
    const timer = setTimeout(() => onChange(next), 350);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <div className="search">
      <MagnifyingGlassIcon size={16} aria-hidden="true" />
      <input
        type="search"
        className="inp"
        aria-label={label}
        placeholder={placeholder}
        maxLength={100}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}

/** "Showing 15 of 97", then Previous and Next. */
export function Paging({
  page,
  lastPage,
  shown,
  total,
  onPage,
}: {
  page: number;
  lastPage: number;
  shown: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="tfoot">
      <span className="sub">
        Showing {formatCount(shown)} of {formatCount(total)}
      </span>
      {lastPage > 1 && (
        <span className="ml-auto flex items-center gap-2">
          <span className="sub">
            Page {page} of {lastPage}
          </span>
          <button
            type="button"
            className="btn sec sm"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ArrowLeftIcon size={14} aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            className="btn sec sm"
            disabled={page >= lastPage}
            onClick={() => onPage(page + 1)}
          >
            Next
            <ArrowRightIcon size={14} aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  );
}

/** Saves a blob the API answered with under `name`. */
export function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  link.click();
  URL.revokeObjectURL(href);
}

/** An Excel export: busy while it downloads, and its error said beside it. */
export function ExportButton({
  fetchFile,
  fileName,
  label = 'Export',
  className = 'btn sec',
}: {
  fetchFile: () => Promise<Blob>;
  fileName: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const run = () => {
    setState('busy');
    fetchFile().then(
      (blob) => {
        saveBlob(blob, fileName);
        setState('idle');
      },
      (error) =>
        setState(
          error instanceof ApiError
            ? error.message
            : "The export didn't download.",
        ),
    );
  };
  return (
    <>
      <button
        type="button"
        className={cx(className, state === 'busy' && 'busy')}
        disabled={state === 'busy'}
        onClick={run}
      >
        {state !== 'busy' && (
          <DownloadSimpleIcon size={16} aria-hidden="true" />
        )}
        {state === 'busy' ? 'Exporting' : label}
      </button>
      {state !== 'idle' && state !== 'busy' && (
        <span className="xerr" role="alert">
          {state}
        </span>
      )}
    </>
  );
}

/** The teal bar that appears when rows are picked. */
export function BulkBar({
  count,
  noun,
  onClear,
  children,
}: {
  count: number;
  noun: string;
  onClear: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bulk" role="region" aria-label="Picked rows">
      <b>
        {formatCount(count)} {noun} selected
      </b>
      {children}
      <button type="button" className="btn ghost sm ml-auto" onClick={onClear}>
        <XIcon size={14} aria-hidden="true" />
        Clear
      </button>
    </div>
  );
}
