"use client";

import dynamic from "next/dynamic";

// Recharts is large; load it after the page text so first paint stays fast.
// The placeholder has the chart's height to avoid layout shift.
const RiverChartLazy = dynamic(() => import("@/components/RiverChart"), {
  ssr: false,
  loading: () => <div className="h-64 w-full bg-rule/40 sm:h-80" />,
});

export default function LazyRiverChart(
  props: React.ComponentProps<typeof RiverChartLazy>,
) {
  return (
    <div className="min-h-[calc(16rem+2.25rem)] sm:min-h-[calc(20rem+2.25rem)]">
      <RiverChartLazy {...props} />
    </div>
  );
}
