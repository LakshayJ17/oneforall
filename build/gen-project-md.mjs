// Regenerates the tool catalogue section of PROJECT.md from the registry (run: node build/gen-project-md.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, TOOLS } from '../src/registry.js';
import { CONVERSIONS } from '../src/conversions.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const have = new Set();
for (const d of fs.readdirSync(path.join(root, 'src/tools'))) for (const f of fs.readdirSync(path.join(root, 'src/tools', d))) if (f.endsWith('.js') && !f.startsWith('_')) have.add(f.slice(0, -3));
const esc = (s) => s.replace(/\|/g, '\\|');
const missing = TOOLS.filter((t) => !have.has(t.id)).map((t) => t.id);
if (missing.length) throw new Error(`Registry tools without a module in src/tools: ${missing.join(', ')}`);
let out = '';
out += `**${TOOLS.length} tools in ${CATEGORIES.length} categories** and **${CONVERSIONS.length} conversion pages**. `;
out += 'Each tool lives at `/<id>` (for example `/merge-pdf`).\n\n';
out += '| Category | Tools |\n|---|---|\n';
for (const c of CATEGORIES) out += `| ${c.name} | ${TOOLS.filter((t) => t.cat === c.id).length} |\n`;
for (const c of CATEGORIES) {
  const list = TOOLS.filter((t) => t.cat === c.id);
  out += `\n### ${c.name} (${list.length})\n\n${c.blurb}\n\n| Tool | URL | What it does |\n|---|---|---|\n`;
  for (const t of list) out += `| ${esc(t.name)} | \`/${t.id}\` | ${esc(t.desc)} |\n`;
}
out += `\n### Conversion pages (${CONVERSIONS.length})\n\nShortcut pages that open a tool with the right options already set. All of them are listed at \`/conversions\`.\n\n`;
const groups = {};
for (const cv of CONVERSIONS) (groups[cv.tool] ||= []).push(cv);
out += '| Tool | Pages |\n|---|---|\n';
for (const [tool, list] of Object.entries(groups)) out += `| ${TOOLS.find((t) => t.id === tool)?.name || tool} | ${list.map((x) => `\`/${x.slug}\``).join(', ')} |\n`;
const md = path.join(root, 'PROJECT.md');
const doc = fs.readFileSync(md, 'utf8');
const a = '<!-- catalogue:start -->', b = '<!-- catalogue:end -->';
fs.writeFileSync(md, doc.slice(0, doc.indexOf(a) + a.length) + '\n' + out + doc.slice(doc.indexOf(b)));
console.log(`PROJECT.md: ${TOOLS.length} tools, ${CONVERSIONS.length} conversions`);
