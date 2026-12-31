// The page's weather: a soft light behind the lead, in the colour of the day (red up, green down, grey
// unchanged). It says nothing the signed number beside it does not say.
export default function Aura({ value }: { value: number | null | undefined }) {
  return <div aria-hidden="true" className="aura" data-dir={!value ? "flat" : value > 0 ? "up" : "down"} />;
}
