import { getContent, indicator } from "@/lib/content";

import InfoPopover from "./InfoPopover";

function fill(text: string, values?: Record<string, string | number>): string {
  return values
    ? text.replace(/\{(\w+)\}/g, (m, k: string) => String(values[k] ?? m))
    : text;
}

// Server wrapper: the ⓘ for one indicator in content/indicators.yaml.
export default function Info({
  k,
  now,
  date,
  align,
  values,
  children,
}: {
  /** indicator key in content/indicators.yaml */
  k: string;
  /** 3. current state: value, badge, comparison */
  now?: React.ReactNode;
  date?: string | null;
  align?: "left" | "right";
  /** values for {placeholders} in the calculation text */
  values?: Record<string, string | number>;
  /** extra calculation notes (thresholds, scope) shown under 看算法 */
  children?: React.ReactNode;
}) {
  const c = getContent();
  const { what, why, calc, source, update } = indicator(k);
  return (
    <InfoPopover
      text={{ what, why, calc: fill(calc, values), source, update }}
      labels={c.labels}
      disclaimer={c.disclaimer}
      now={now}
      calcExtra={children}
      date={date}
      align={align}
    />
  );
}
