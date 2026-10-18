"use client";

import dynamic from "next/dynamic";

// Recharts is large; load it after the page text so first paint stays fast.
// The placeholder has the chart's height to avoid layout shift.
const RiverChartLazy = dynamic(() => import("@/components/RiverChart"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl bg-gray-100 sm:h-80" />,
});

export default RiverChartLazy;
