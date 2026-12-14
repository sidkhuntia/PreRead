import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./MultiFilter.css";

export interface MultiFilterOption {
  id: string;
  name: string;
}

interface MultiFilterProps {
  label: string;
  options: MultiFilterOption[];
  value: string[];
  onChange: (ids: string[]) => void;
}

export function MultiFilter({ label, options, value, onChange }: MultiFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const labelId = `${uid}-label`;
  const panelId = `${uid}-panel`;

  const selected = useMemo(() => new Set(value), [value]);
  const selectedNames = useMemo(
    () => options.filter((o) => selected.has(o.id)).map((o) => o.name),
    [options, selected],
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const toggle = (id: string) => {
    onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  };

  const allLabel = `All ${label.toLowerCase()}`;
  const summary =
    value.length === 0
      ? allLabel
      : value.length === 1 && selectedNames.length === 1
        ? selectedNames[0]
        : `${value.length} selected`;

  return (
    <div
      className="filter-field multi-filter"
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          close(true);
        }
      }}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <span id={labelId}>{label}</span>
      <button
        ref={buttonRef}
        type="button"
        className="multi-filter-control"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-labelledby={`${labelId} ${uid}-summary`}
        title={selectedNames.length > 1 ? selectedNames.join(", ") : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span id={`${uid}-summary`} className="multi-filter-summary" data-empty={selectedNames.length === 0}>
          {summary}
        </span>
        <span className="multi-filter-caret" aria-hidden="true" />
      </button>
      {open && (
        <div className="multi-filter-panel" id={panelId} role="dialog" aria-label={`Filter by ${label.toLowerCase()}`}>
          <div className="multi-filter-tools">
            <input
              ref={searchRef}
              type="search"
              className="multi-filter-search"
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button
              type="button"
              className="multi-filter-clear"
              disabled={value.length === 0}
              onClick={() => onChange([])}
            >
              Clear
            </button>
          </div>
          <ul className="multi-filter-list" aria-label={label}>
            {visible.map((option) => (
              <li key={option.id}>
                <label className="multi-filter-option">
                  <input
                    type="checkbox"
                    checked={selected.has(option.id)}
                    onChange={() => toggle(option.id)}
                  />
                  <span>{option.name}</span>
                </label>
              </li>
            ))}
            {visible.length === 0 && <li className="multi-filter-empty">No matches</li>}
          </ul>
          <div className="multi-filter-foot">
            {value.length === 0 ? `${allLabel} included` : `${value.length} of ${options.length} selected`}
          </div>
        </div>
      )}
    </div>
  );
}
