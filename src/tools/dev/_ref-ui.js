// Small UI helpers shared by the reference developer tools.
import { h, icon } from '../../ui.js';
import './_ref.css';

const ICONS = { ok: 'CircleCheck', err: 'CircleX', warn: 'TriangleAlert', info: 'Info' };
/** Coloured message line. kind: ok | err | warn | info */
export const msg = (kind, text) => h('div', { class: `rf-msg ${kind}` }, icon(ICONS[kind] || 'Info', 16), h('span', {}, text));
/** Definition list from [[label, value], ...] (values may be nodes). */
export const kvList = (pairs) => h('dl', { class: 'rf-kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
