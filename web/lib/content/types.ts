// Shapes of content/indicators.yaml (readability spec articles 0-8).

export interface Indicator {
  label: string;
  /** technical term shown in brackets after the label, with a glossary popover */
  term?: string;
  what: string;
  why: string;
  calc: string;
  source: string;
  update: string;
  /** false: module-level note, not listed in the glossary */
  glossary?: boolean;
}

export interface GlossaryExtra {
  term: string;
  what: string;
}

export type Tone = "low" | "mid" | "high" | "up" | "down" | "flat";

export interface Content {
  disclaimer: string;
  labels: Record<string, string>;
  glossary_page: Record<string, string>;
  indicators: Record<string, Indicator>;
  glossary_extra: Record<string, GlossaryExtra>;
  color_guide: {
    title: string;
    open: string;
    close: string;
    items: { key: string; title: string; text: string }[];
    note: string;
    links: Record<string, string>;
    price: { up: string; down: string; flat: string };
    status: { low: string; mid: string; high: string };
  };
  mood: Record<"green" | "yellow" | "red", { emoji: string; word: string }>;
  cycle: Record<string, string>;
  industry_map: {
    title: string;
    showing: string;
    switched: string;
    mode_label: string;
    count: string;
    none: string;
    themes_title: string;
    themes_note: string;
    themes_count: string;
    modes: Record<string, string>;
    legend: Record<string, { tone: Tone; text: string }[]>;
  };
  volume_profile: Record<string, string>;
  summaries: Record<string, string>;
}

/** What a glossary popover and the glossary page need for one term. */
export interface GlossaryEntry {
  key: string;
  term: string;
  label?: string;
  what: string;
  why?: string;
  calc?: string;
}
