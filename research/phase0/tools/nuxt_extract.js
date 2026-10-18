// Evaluate only the window.__NUXT__ expression in an empty vm context and print stock holdings.
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const m = html.match(/<script>window\.__NUXT__=([\s\S]*?);<\/script>/);
if (!m) { console.error('no __NUXT__'); process.exit(1); }
const data = vm.runInNewContext('(' + m[1] + ')', Object.create(null), { timeout: 2000 });
const out = [];
(function walk(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) return o.forEach(walk);
  const keys = Object.keys(o);
  const code = o.code ?? o.stkcd ?? o.StkCd ?? o.ProductCode;
  if (code && /^\d{4,6}[A-Z]?$/.test(String(code)) && (o.name || o.ch_name || o.ProductName))
    out.push({ code: String(code), name: o.name ?? o.ch_name ?? o.ProductName, weight: o.weights ?? o.weight ?? o.ratio ?? null, keys });
  keys.forEach(k => walk(o[k]));
})(data);
console.log(JSON.stringify(out));
