"use client";

import { useEffect, useState } from "react";

import { formatNumber } from "@/lib/format";

export interface AlertMetric {
  key: string;
  label: string;
  value: number;
}

interface Alert {
  id: string;
  metric: string;
  op: "above" | "below";
  value: number;
}

// User-defined reminders, kept only in this browser. No default or suggested thresholds.
const KEY = "market-alerts-v1";

function load(): Alert[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Alert[];
    return Array.isArray(parsed)
      ? parsed.filter(
          (a) => typeof a.metric === "string" && Number.isFinite(a.value),
        )
      : [];
  } catch {
    return [];
  }
}

function save(alerts: Alert[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(alerts));
  } catch {
    // storage blocked: the list still works for this visit
  }
}

const fill = (s: string, v: Record<string, string>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

export default function AlertBox({
  metrics,
  text,
}: {
  metrics: AlertMetric[];
  text: Record<string, string>;
}) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [metric, setMetric] = useState(metrics[0]?.key ?? "");
  const [op, setOp] = useState<"above" | "below">("above");
  const [value, setValue] = useState("");

  useEffect(() => setAlerts(load()), []);

  const update = (next: Alert[]) => {
    setAlerts(next);
    save(next);
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const v = Number(value);
    if (value.trim() === "" || !Number.isFinite(v)) return;
    update([...alerts, { id: `${Date.now()}`, metric, op, value: v }]);
    setValue("");
  };
  const byKey = new Map(metrics.map((m) => [m.key, m]));
  const fmt = (v: number) => formatNumber(v, Math.abs(v) >= 1000 ? 0 : 2);

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">{text.alert_intro}</p>
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 text-sm">
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.alert_metric}</span>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="border-b border-ink bg-transparent py-1.5 text-ink outline-none"
          >
            {metrics.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.alert_op}</span>
          <select
            value={op}
            onChange={(e) => setOp(e.target.value as "above" | "below")}
            className="border-b border-ink bg-transparent py-1.5 text-ink outline-none"
          >
            <option value="above">{text.alert_above}</option>
            <option value="below">{text.alert_below}</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.alert_value}</span>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-28 border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-white hover:opacity-90"
        >
          {text.alert_add}
        </button>
      </form>
      {alerts.length === 0 ? (
        <p className="text-sm text-muted">{text.alert_empty}</p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const m = byKey.get(a.metric);
            if (!m) return null;
            const hit =
              a.op === "above" ? m.value > a.value : m.value < a.value;
            const opText =
              a.op === "above" ? text.alert_above : text.alert_below;
            return (
              <li
                key={a.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-sm ${hit ? "border-brand bg-brand/5 text-ink" : "border-rule text-ink-soft"}`}
              >
                <span>
                  {fill(hit ? text.alert_hit : text.alert_wait, {
                    metric: m.label,
                    current: fmt(m.value),
                    op: opText,
                    value: fmt(a.value),
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => update(alerts.filter((x) => x.id !== a.id))}
                  className="shrink-0 text-xs text-muted hover:text-poor"
                >
                  {text.alert_remove}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted">{text.alert_note}</p>
    </div>
  );
}
