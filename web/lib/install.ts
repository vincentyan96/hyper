// Which way this browser can put the site on the phone's home screen (spec B5).
export type InstallWay =
  /** the browser offers its own install dialog (Chrome and others on Android) */
  | "prompt"
  /** iPhone / iPad: 分享 > 加入主畫面 */
  | "ios"
  /** opened inside another app (LINE, Facebook…), which cannot install: open the browser first */
  | "in-app"
  | null;

const IN_APP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/;

export function installWay(ua: string, opts: { standalone: boolean; canPrompt: boolean; touchPoints: number }): InstallWay {
  if (opts.standalone) return null;
  // iPadOS reports itself as a Mac with a touch screen
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && opts.touchPoints > 1);
  if ((ios || /Android/.test(ua)) && IN_APP.test(ua)) return "in-app";
  if (opts.canPrompt) return "prompt";
  return ios ? "ios" : null;
}

/** LINE opens a link in the phone's own browser when it carries this parameter. */
export function externalUrl(href: string): string {
  const u = new URL(href);
  u.searchParams.set("openExternalBrowser", "1");
  return u.toString();
}
