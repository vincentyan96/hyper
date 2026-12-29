// A calendar page: weekday over the day of the month, for event lists.
export default function DateTile({ date, weekday }: { date: string; weekday: string }) {
  return (
    <span className="flex w-12 shrink-0 flex-col items-center rounded-[10px] bg-paper py-1 leading-tight">
      <span className="text-[11px] text-muted">週{weekday}</span>
      <span className="text-[15px] font-semibold tabular-nums text-ink">
        {Number(date.slice(5, 7))}/{Number(date.slice(8, 10))}
      </span>
    </span>
  );
}
