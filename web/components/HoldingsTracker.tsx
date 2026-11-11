"use client";

import Link from "next/link";
import { Pencil, Plus, Settings, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";

import Change from "@/components/Change";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import {
  type Consent,
  loadConsent,
  loadManual,
  saveConsent,
  saveManual,
} from "@/lib/portfolio/consent";
import { type Holding, upsertHolding, validCost } from "@/lib/portfolio/holdings";
import { loadHoldings, onHoldingsChange } from "@/lib/portfolio/store";
import { type Quote, type Tracking, track } from "@/lib/portfolio/tracking";

export type TrackerQuote = Quote & { name: string; href: string };

// Home "持股追蹤" card. Reads 我的持股 only after consent; otherwise the user keeps a separate
// manual list here. Everything stays in this browser: prices come from the site's own JSON.
const MAX_SLICES = 5;
const SLICE_COLOURS = [
  "var(--color-brand)",
  "var(--color-etf)",
  "var(--color-portfolio)",
  "var(--color-gold)",
  "#5e5ce6",
];
const OTHER_COLOUR = "var(--color-muted)";
const MAX_HITS = 6;

const yuan = (v: number) => `${formatNumber(Math.round(v), 0)} 元`;
const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));

function Donut({
  slices,
}: {
  slices: { label: string; weight: number; colour: string }[];
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" aria-hidden="true">
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-paper)" strokeWidth="18" />
      {slices.map((s) => {
        const len = s.weight * c;
        const el = (
          <circle
            key={s.label}
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={s.colour}
            strokeWidth="18"
            strokeDasharray={`${Math.max(0, len - (slices.length > 1 ? 1 : 0))} ${c}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 60 60)"
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

function Weights({
  data,
  quotes,
  text,
}: {
  data: Tracking;
  quotes: Record<string, TrackerQuote>;
  text: Record<string, string>;
}) {
  const top = data.positions.slice(0, MAX_SLICES);
  const rest = data.positions.slice(MAX_SLICES);
  const slices = top.map((p, i) => ({
    label: `${p.code} ${quotes[p.code]?.name ?? ""}`,
    weight: p.weight,
    colour: SLICE_COLOURS[i],
  }));
  if (rest.length)
    slices.push({
      label: text.track_other,
      weight: rest.reduce((s, p) => s + p.weight, 0),
      colour: OTHER_COLOUR,
    });
  return (
    <figure className="space-y-3">
      <figcaption className="text-[13px] text-muted">{text.track_weights}</figcaption>
      <div className="flex items-center gap-4">
        <Donut slices={slices} />
        <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
          {slices.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: s.colour }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
              <span className="tabular-nums text-ink">{formatPercent(s.weight)}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

function Summary({
  data,
  quotes,
  asOf,
  text,
}: {
  data: Tracking;
  quotes: Record<string, TrackerQuote>;
  asOf: string;
  text: Record<string, string>;
}) {
  const pill = (v: number | null, pct: number | null) =>
    v === null ? (
      <span className="text-sm text-muted">—</span>
    ) : (
      <Change
        value={v}
        text={`${yuan(Math.abs(v))}${pct !== null ? `（${formatPercent(Math.abs(pct))}）` : ""}`}
      />
    );
  const notes = [
    data.missing_cost && fill(text.track_missing_cost, { count: data.missing_cost }),
    data.missing_shares && fill(text.track_missing_shares, { count: data.missing_shares }),
    data.unpriced && fill(text.track_unpriced, { count: data.unpriced }),
  ].filter(Boolean) as string[];
  return (
    <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
      <div className="space-y-3">
        <div className="rounded-xl bg-paper p-4">
          <p className="text-[13px] text-muted">{text.track_value}</p>
          <p className="mt-1 font-display text-[26px] font-semibold tabular-nums tracking-tight text-ink">
            {yuan(data.value)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-ink-soft">
            {data.cost > 0
              ? fill(text.track_cost, { cost: yuan(data.cost) })
              : text.track_cost_none}
          </p>
        </div>
        <dl className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
          <div className="rounded-xl bg-paper p-3">
            <dt className="text-[13px] text-muted">{text.track_pnl}</dt>
            <dd className="mt-1.5">{pill(data.pnl, data.pnl_pct)}</dd>
          </div>
          <div className="rounded-xl bg-paper p-3">
            <dt className="text-[13px] text-muted">{text.track_day}</dt>
            <dd className="mt-1.5">{pill(data.day, data.day_pct)}</dd>
          </div>
        </dl>
        <div className="space-y-0.5 text-xs leading-relaxed text-muted">
          <p className="tabular-nums">{fill(text.track_as_of, { date: asOf })}</p>
          {notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      </div>
      <Weights data={data} quotes={quotes} text={text} />
    </div>
  );
}

type Draft = { code: string | null; query: string; shares: string; cost: string; editing: boolean };

function ManualEditor({
  list,
  quotes,
  text,
  onChange,
}: {
  list: Holding[];
  quotes: Record<string, TrackerQuote>;
  text: Record<string, string>;
  onChange: (next: Holding[]) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = { stock: useId(), shares: useId(), cost: useId() };
  const entries = Object.entries(quotes);

  const q = draft && !draft.code ? draft.query.trim().toLowerCase() : "";
  const hits = q
    ? entries
        .filter(([code, v]) => code.toLowerCase().startsWith(q) || v.name.toLowerCase().includes(q))
        .slice(0, MAX_HITS)
    : [];

  const save = () => {
    if (!draft) return;
    if (!draft.code) return setError(text.track_manual_pick);
    const shares = Math.round(Number(draft.shares.replace(/[^\d.]/g, "")));
    if (!(shares > 0)) return setError(text.track_manual_bad_shares);
    const cost = validCost(Number(draft.cost.replace(/[^\d.]/g, "")));
    onChange(upsertHolding(list, { code: draft.code, shares, ...(cost !== undefined && { cost }) }));
    setDraft(null);
    setError(null);
  };

  const input =
    "h-10 w-full rounded-lg border border-rule bg-surface px-3 text-base tabular-nums text-ink placeholder:text-muted";

  return (
    <div className="space-y-3">
      {list.length > 0 && (
        <div className="space-y-1">
          <p className="text-[13px] text-muted">{text.track_manual_title}</p>
          <ul className="divide-y divide-rule">
            {list.map((h) => {
              const name = quotes[h.code]?.name ?? h.code;
              return (
                <li key={h.code} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">
                      <span className="mr-1.5 tabular-nums text-muted">{h.code}</span>
                      {name}
                    </span>
                    <span className="block text-xs tabular-nums text-muted">
                      {fill(text.track_manual_row, {
                        shares: formatNumber(h.shares ?? 0, 0),
                        cost: h.cost !== undefined ? `${formatPrice(h.cost)} 元` : "—",
                      })}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${text.track_manual_edit}：${name}`}
                    className="rounded-lg p-2 text-muted hover:text-ink"
                    onClick={() => {
                      setError(null);
                      setDraft({
                        code: h.code,
                        query: name,
                        shares: h.shares ? String(h.shares) : "",
                        cost: h.cost !== undefined ? String(h.cost) : "",
                        editing: true,
                      });
                    }}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${text.track_manual_delete}：${name}`}
                    className="rounded-lg p-2 text-muted hover:text-ink"
                    onClick={() => {
                      if (window.confirm(fill(text.track_manual_delete_confirm, { name })))
                        onChange(list.filter((x) => x.code !== h.code));
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {draft ? (
        <div className="space-y-3 rounded-xl bg-paper p-3">
          <div className="space-y-1">
            <label htmlFor={ids.stock} className="text-[13px] text-muted">
              {text.track_manual_stock}
            </label>
            <input
              id={ids.stock}
              type="search"
              autoComplete="off"
              disabled={draft.editing}
              value={draft.query}
              onChange={(e) => setDraft({ ...draft, code: null, query: e.target.value })}
              className={`${input} disabled:text-ink-soft`}
            />
            {q && (
              <ul className="divide-y divide-rule rounded-lg bg-surface">
                {hits.length === 0 ? (
                  <li className="px-3 py-2 text-sm text-muted">{text.track_manual_none}</li>
                ) : (
                  hits.map(([code, v]) => (
                    <li key={code}>
                      <button
                        type="button"
                        className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-paper"
                        onClick={() => {
                          const held = list.find((x) => x.code === code);
                          setDraft({
                            ...draft,
                            code,
                            query: `${code} ${v.name}`,
                            shares: held?.shares ? String(held.shares) : draft.shares,
                            cost: held?.cost !== undefined ? String(held.cost) : draft.cost,
                          });
                        }}
                      >
                        <span className="mr-1.5 tabular-nums text-muted">{code}</span>
                        {v.name}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={ids.shares} className="text-[13px] text-muted">
                {text.track_manual_shares}
              </label>
              <input
                id={ids.shares}
                inputMode="numeric"
                value={draft.shares}
                onChange={(e) => setDraft({ ...draft, shares: e.target.value.replace(/[^\d,]/g, "") })}
                className={`${input} text-right`}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={ids.cost} className="text-[13px] text-muted">
                {text.track_manual_cost}
              </label>
              <input
                id={ids.cost}
                inputMode="decimal"
                value={draft.cost}
                onChange={(e) => setDraft({ ...draft, cost: e.target.value.replace(/[^\d.,]/g, "") })}
                className={`${input} text-right`}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-ink-soft">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-rule px-4 py-2 text-sm text-ink-soft"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              {text.track_manual_cancel}
            </button>
            <button
              type="button"
              className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white"
              onClick={save}
            >
              {text.track_manual_save}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm text-white"
          onClick={() => setDraft({ code: null, query: "", shares: "", cost: "", editing: false })}
        >
          <Plus size={14} aria-hidden="true" />
          {text.track_manual_add}
        </button>
      )}
    </div>
  );
}

function ConsentPanel({
  text,
  onChoose,
}: {
  text: Record<string, string>;
  onChoose: (v: "granted" | "denied") => void;
}) {
  const [checked, setChecked] = useState(false);
  const id = useId();
  return (
    <div className="space-y-3 rounded-xl bg-paper p-4" role="group" aria-labelledby={`${id}-t`}>
      <p id={`${id}-t`} className="font-medium text-ink">
        {text.track_consent_title}
      </p>
      <p className="text-sm leading-relaxed text-ink-soft">{text.track_consent_body}</p>
      <label htmlFor={id} className="flex items-center gap-2 text-sm text-ink">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="h-5 w-5 accent-[var(--color-brand)]"
        />
        {text.track_consent_check}
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!checked}
          className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          onClick={() => onChoose("granted")}
        >
          {text.track_consent_agree}
        </button>
        <button
          type="button"
          className="rounded-lg border border-rule px-4 py-2 text-sm text-ink-soft"
          onClick={() => onChoose("denied")}
        >
          {text.track_consent_decline}
        </button>
      </div>
      <p className="text-xs text-muted">{text.track_consent_note}</p>
    </div>
  );
}

function SettingsPanel({
  consent,
  manualCount,
  text,
  onClose,
  onGrant,
  onDeny,
}: {
  consent: "granted" | "denied";
  manualCount: number;
  text: Record<string, string>;
  onClose: () => void;
  onGrant: (replace: boolean) => void;
  onDeny: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const name = useId();
  return (
    <div className="space-y-3 rounded-xl bg-paper p-4">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium text-ink">{text.track_settings_title}</legend>
        {(["granted", "denied"] as const).map((v) => (
          <label key={v} className="flex items-start gap-2 text-sm text-ink">
            <input
              type="radio"
              name={name}
              checked={consent === v}
              onChange={() => {
                if (v === "denied") return onDeny();
                if (manualCount > 0) setAsking(true);
                else onGrant(false);
              }}
              className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
            />
            {v === "granted" ? text.track_settings_linked : text.track_settings_manual}
          </label>
        ))}
      </fieldset>
      {asking && (
        <div role="alertdialog" aria-label={text.track_settings_linked} className="space-y-2 rounded-lg bg-surface p-3">
          <p className="text-sm leading-relaxed text-ink">
            {fill(text.track_replace_body, { count: manualCount })}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white"
              onClick={() => {
                setAsking(false);
                onGrant(true);
              }}
            >
              {text.track_replace_yes}
            </button>
            <button
              type="button"
              className="rounded-lg border border-rule px-3 py-2 text-sm text-ink"
              onClick={() => {
                setAsking(false);
                onGrant(false);
              }}
            >
              {text.track_replace_keep}
            </button>
            <button
              type="button"
              className="px-3 py-1.5 text-sm text-muted hover:text-ink"
              onClick={() => setAsking(false)}
            >
              {text.track_replace_cancel}
            </button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted">{text.track_consent_body}</p>
      <div className="flex justify-end">
        <button
          type="button"
          className="rounded-lg border border-rule px-4 py-2 text-sm text-ink-soft"
          onClick={onClose}
        >
          {text.track_settings_close}
        </button>
      </div>
    </div>
  );
}

export default function HoldingsTracker({
  quotes,
  asOf,
  text,
}: {
  quotes: Record<string, TrackerQuote>;
  asOf: string;
  text: Record<string, string>;
}) {
  // undefined until read from this browser (avoids a flash of the consent panel)
  const [consent, setConsent] = useState<Consent | undefined>(undefined);
  const [linked, setLinked] = useState<Holding[]>([]);
  const [manual, setManual] = useState<Holding[]>([]);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    const sync = () => {
      const c = loadConsent();
      setConsent(c);
      // 我的持股 is read only with consent
      setLinked(c === "granted" ? loadHoldings() : []);
      setManual(loadManual());
    };
    sync();
    return onHoldingsChange(sync);
  }, []);

  if (consent === undefined) return <div className="h-24" aria-hidden="true" />;
  if (consent === null)
    return (
      <ConsentPanel
        text={text}
        onChoose={(v) => {
          saveConsent(v);
          setConsent(v);
        }}
      />
    );

  const source = consent === "granted" ? linked : manual;
  const data = track(source, quotes);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-xs text-muted">
        <span>{consent === "granted" ? text.track_source_linked : text.track_source_manual}</span>
        <button
          type="button"
          aria-expanded={settings}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 hover:text-ink"
          onClick={() => setSettings((v) => !v)}
        >
          <Settings size={14} aria-hidden="true" />
          {text.track_settings}
        </button>
      </div>

      {settings && (
        <SettingsPanel
          consent={consent}
          manualCount={manual.length}
          text={text}
          onClose={() => setSettings(false)}
          onDeny={() => saveConsent("denied")}
          onGrant={(replace) => {
            if (replace) saveManual([]);
            saveConsent("granted");
          }}
        />
      )}

      {data ? (
        <Summary data={data} quotes={quotes} asOf={asOf} text={text} />
      ) : consent === "granted" ? (
        <Link
          href="/portfolio/"
          className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink"
        >
          {text.track_empty_linked}
          <span className="mt-1 block text-brand">{text.track_empty_link}</span>
        </Link>
      ) : (
        <p className="rounded-xl bg-paper p-4 text-sm text-ink-soft">{text.track_empty_manual}</p>
      )}

      {consent === "denied" ? (
        <ManualEditor
          list={manual}
          quotes={quotes}
          text={text}
          onChange={(next) => {
            setManual(next);
            saveManual(next);
          }}
        />
      ) : (
        data && (
          <Link href="/portfolio/" className="inline-block text-xs text-brand hover:underline">
            {text.home_holdings_manage}
          </Link>
        )
      )}
    </div>
  );
}
