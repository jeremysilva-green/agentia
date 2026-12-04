"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/cn";

type City = { id: string; label: string };

/**
 * Searchable picker over SIFEN's official city list (fiscal city for the
 * electronic invoice). Queries /api/sifen-cities as the user types instead
 * of loading all ≈6,800 cities. Submits the chosen city's id as `name`.
 */
export function SifenCityPicker({
  name,
  label,
  labelClassName,
  inputClassName,
  panelClassName,
  optionClassName,
  onChange,
  defaultValue,
  required,
  error,
}: {
  name: string;
  label: string;
  labelClassName?: string;
  inputClassName?: string;
  panelClassName?: string;
  optionClassName?: string;
  onChange?: (id: string) => void;
  defaultValue?: string | null;
  required?: boolean;
  error?: string;
}) {
  const inputId = useId();
  const [selected, setSelected] = useState<City | null>(null);
  const [text, setText] = useState("");
  const [results, setResults] = useState<City[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Show the saved city's name when editing an existing profile.
  useEffect(() => {
    if (!defaultValue) return;
    let cancelled = false;
    fetch(`/api/sifen-cities?id=${encodeURIComponent(defaultValue)}`)
      .then((r) => r.json())
      .then((d: { cities: City[] }) => {
        if (!cancelled && d.cities[0]) {
          setSelected(d.cities[0]);
          setText(d.cities[0].label);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [defaultValue]);

  // Debounced search, started from the typing handler (not an effect).
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<AbortController | null>(null);
  function search(raw: string) {
    if (timer.current) clearTimeout(timer.current);
    inflight.current?.abort();
    const q = raw.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(() => {
      const ctrl = new AbortController();
      inflight.current = ctrl;
      fetch(`/api/sifen-cities?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { cities: City[] }) => {
          setResults(d.cities);
          setLoading(false);
        })
        .catch(() => {});
    }, 250);
  }

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function choose(c: City) {
    setSelected(c);
    setText(c.label);
    setOpen(false);
    onChange?.(c.id);
  }

  return (
    <div ref={wrapRef} className="relative flex flex-col gap-1.5">
      <label htmlFor={inputId} className={cn("text-sm font-medium", labelClassName ?? "text-slate-700")}>
        {label}
      </label>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${inputId}-list`}
          aria-autocomplete="list"
          placeholder="Escribí tu ciudad, ej. Luque"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (selected) onChange?.("");
            setSelected(null);
            setOpen(true);
            search(e.target.value);
          }}
          onFocus={() => setOpen(true)}
          className={cn(
            "h-10 w-full rounded-xl border border-slate-200 bg-snow pr-9 pl-9 text-sm text-prussian outline-none transition-colors placeholder:text-slate-400 focus:border-sage focus:ring-2 focus:ring-sage/20",
            error && "border-red-400",
            inputClassName
          )}
        />
        {loading && <Loader2 size={15} className="absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-slate-400" />}
        {!loading && selected && <Check size={15} className="absolute top-1/2 right-3 -translate-y-1/2 text-emerald-500" />}
      </div>
      {/* Native validation: the visible text box isn't the submitted value. */}
      <input
        tabIndex={-1}
        aria-hidden
        name={name}
        value={selected?.id ?? ""}
        required={required}
        onChange={() => {}}
        onInvalid={(e) => {
          (e.target as HTMLInputElement).setCustomValidity("Elegí tu ciudad de la lista.");
          document.getElementById(inputId)?.focus();
          setOpen(true);
        }}
        onInput={(e) => (e.target as HTMLInputElement).setCustomValidity("")}
        className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
      />
      {open && text.trim().length >= 2 && !(selected && text === selected.label) && (
        <ul
          id={`${inputId}-list`}
          role="listbox"
          className={cn(
            "absolute top-full z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 text-sm text-prussian shadow-lg",
            panelClassName
          )}
        >
          {results.length === 0 && !loading && <li className="px-3 py-2 text-slate-400">No encontramos esa ciudad.</li>}
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected?.id === c.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(c)}
                className={cn("w-full px-3 py-2 text-left hover:bg-slate-100", optionClassName)}
              >
                {c.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
