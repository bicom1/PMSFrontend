import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';

export default function ProcedureMultiSelect({
  label = 'Procedure',
  options = [],
  values = [],
  onChange,
  error,
  placeholder = 'Select procedure',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);
  const listId = useId();
  const selected = new Set((values || []).map(String));
  const selectedLabels = options
    .filter((option) => selected.has(String(option.value)))
    .map((option) => option.label);
  const hasValue = selectedLabels.length > 0;
  const buttonText = hasValue ? selectedLabels.join(', ') : placeholder;

  useEffect(() => {
    const close = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filtered = options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()));

  function toggle(value) {
    const next = selected.has(String(value))
      ? (values || []).filter((item) => String(item) !== String(value))
      : [...(values || []), String(value)];
    onChange(next);
  }

  function clearSelection(event) {
    event.preventDefault();
    event.stopPropagation();
    onChange([]);
    setOpen(false);
    setQuery('');
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      {label && <span className="label">{label}</span>}
      <div className="field flex items-center gap-1 text-left">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 bg-transparent text-left outline-none"
          onClick={() => setOpen((current) => !current)}
        >
          <span className={`min-w-0 flex-1 truncate ${hasValue ? 'text-slate-800' : 'text-slate-400'}`}>{buttonText}</span>
          <ChevronDown size={18} className="shrink-0 text-slate-400" />
        </button>
        {hasValue && (
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={clearSelection}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {open && (
        <>
          <button type="button" className="fixed inset-0 z-40 bg-ink-950/40 sm:hidden" aria-label="Close list" onClick={() => setOpen(false)} />
          <div id={listId} className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:right-0 sm:z-30 sm:mt-1 sm:max-h-72 sm:rounded-xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:hidden">
              <p className="min-w-0 truncate text-base font-bold text-ink-900">{label || placeholder}</p>
              <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <input
              className="w-full border-b border-slate-100 px-3 py-3 text-base outline-none"
              placeholder="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ul className="min-h-0 flex-1 overflow-auto py-1">
              {filtered.length === 0 && <li className="px-3 py-3 text-base text-slate-400">No matches</li>}
              {filtered.map((option) => {
                const isSelected = selected.has(String(option.value));
                return (
                  <li key={option.value}>
                    <button
                      type="button"
                      className={`flex w-full items-center justify-between gap-2 break-words px-3 py-3 text-left text-base hover:bg-teal-50 ${isSelected ? 'bg-teal-50 font-bold text-teal-900' : ''}`}
                      onClick={() => toggle(option.value)}
                    >
                      <span>{option.label}</span>
                      {isSelected && <Check size={16} className="shrink-0 text-brand-700" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </div>
  );
}
