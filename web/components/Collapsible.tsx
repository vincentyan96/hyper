import ModuleCard from "@/components/ModuleCard";
import { getCopy, t } from "@/lib/data";

// One module of a page: a card with its gist that opens the whole content as a sheet (ModuleCard).
// The line at the foot of the card says what opening it shows (copy `open_<id>`).
export default function Collapsible({
  id,
  labels: _labels,
  ...rest
}: Omit<React.ComponentProps<typeof ModuleCard>, "text"> & {
  /** 看更多 / 收合, for callers that still pass them */
  labels?: { more: string; less: string };
}) {
  const copy = getCopy();
  const key = `open_${id.replace(/-/g, "_")}`;
  return (
    <ModuleCard
      id={id}
      text={{ open: t(copy, copy.ui[key] ? key : "open_default"), close: t(copy, "sheet_close"), edit: t(copy, "sheet_edit") }}
      {...rest}
    />
  );
}
