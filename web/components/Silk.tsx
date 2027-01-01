// The page backdrop, a light and a dark picture on top of each other (.silk in globals.css);
// lib/themeProgress.ts crossfades them while the theme switch moves.
export default function Silk() {
  return (
    <>
      <div aria-hidden="true" className="silk silk-light" />
      <div aria-hidden="true" className="silk silk-dark" />
    </>
  );
}
