/** A headline that only breaks after its commas, never inside a phrase. */
export default function Phrases({ text }: { text: string }) {
  return text.split(/(?<=，)/).map((part) => (
    <span key={part} className="inline-block">
      {part}
    </span>
  ));
}
