// Which modules of the stock page have something to show for a stock: one without data is left out,
// on the page and in the 客製化 picker, instead of standing there empty. Modules not named here always
// say something (no dividend, no announcement is a fact too).
import type { Stock } from "@/lib/types";

const NEEDS: Record<string, (s: Stock) => unknown> = {
  // stocks added in 2027-01 have no summary of their annual report
  position: (s) => s.company_report,
  outlook: (s) => s.company_report || s.capex_history?.length,
  credit: (s) => s.credit,
  events: (s) => s.share_events.length || s.warnings.length,
  returns: (s) => s.technical,
  stress: (s) => s.risk,
  volume_profile: (s) => s.volume_profile,
  holders: (s) => s.holders,
  chips: (s) => s.chips,
  margin: (s) => s.chips?.margin,
  moat: (s) => s.industry_view?.margin || s.industry_view?.working_days?.now || s.industry_view?.report,
};

export const hasModule = (s: Stock, id: string): boolean => Boolean(NEEDS[id]?.(s) ?? !(id in NEEDS));
