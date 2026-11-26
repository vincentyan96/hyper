// Copy for the industry ranking cards (GroupRanking), shared by the industry page and the stock
// page's peer comparison.
import { getContent } from "@/lib/content";
import { t } from "@/lib/data";
import type { Copy } from "@/lib/types";

import type { GroupRankingText } from "@/components/GroupRanking";
import { CELL_METRICS } from "@/lib/industry/groups";

export function rankingText(copy: Copy): GroupRankingText {
  return {
    podium: t(copy, "rank_podium"),
    total: t(copy, "rank_total"),
    om: t(copy, "rank_col_om"),
    revenue: t(copy, "rank_col_revenue"),
    profit: t(copy, "rank_col_profit"),
    yoy: t(copy, "rank_yoy"),
    qoq: t(copy, "rank_qoq"),
    fpe: t(copy, "rank_col_fpe"),
    fcfm: t(copy, "rank_col_fcfm"),
    roe: t(copy, "rank_col_roe"),
    peg: t(copy, "rank_col_peg"),
    eps_yoy: t(copy, "rank_col_eps_yoy"),
    period: t(copy, "rank_period"),
    ttm: t(copy, "rank_basis_ttm"),
    single: t(copy, "rank_basis_single"),
    times: t(copy, "group_unit_times"),
    why_label: t(copy, "rank_why_label"),
    why_line: t(copy, "rank_why_line"),
    why_rank: t(copy, "rank_why_rank"),
    why_growth: t(copy, "rank_why_growth"),
    why_method: t(copy, "rank_method_note"),
    why_footer: t(copy, "rank_why_footer"),
    show_all: t(copy, "group_show_all_rows"),
    show_less: t(copy, "group_show_less"),
    // one glossary for the whole site: content/indicators.yaml
    defs: Object.fromEntries(
      CELL_METRICS.map((k) => {
        const ind = getContent().indicators[k];
        if (!ind) throw new Error(`content/indicators.yaml has no indicator "${k}"`);
        return [k, { term: ind.term ?? ind.label, what: ind.what, calc: ind.calc, why: ind.why }];
      }),
    ) as GroupRankingText["defs"],
    tip: { calc: t(copy, "metric_tip_calc"), why: t(copy, "metric_tip_why") },
  };
}
