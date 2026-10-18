"use client";

import dynamic from "next/dynamic";

// Load Recharts after the text; fixed-height placeholder avoids layout shift.
const IndexChart = dynamic(() => import("@/components/IndexChart"), {
  ssr: false,
  loading: () => <div className="h-56 w-full bg-rule/40 sm:h-72" />,
});

export default IndexChart;
