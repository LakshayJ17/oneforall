// Unix permission maths. Pure functions.

/** mode: integer 0..0o7777 */
export function toSymbolic(mode, type = '-') {
  const bit = (b) => (mode & b) !== 0;
  const tri = (r, w, x, special, lower, upper) => `${bit(r) ? 'r' : '-'}${bit(w) ? 'w' : '-'}${bit(special) ? (bit(x) ? lower : upper) : (bit(x) ? 'x' : '-')}`;
  return type + tri(0o400, 0o200, 0o100, 0o4000, 's', 'S') + tri(0o040, 0o020, 0o010, 0o2000, 's', 'S') + tri(0o004, 0o002, 0o001, 0o1000, 't', 'T');
}

export const toOctal = (mode) => { const s = (mode & 0o7777).toString(8).padStart(3, '0'); return s.length > 3 ? s.padStart(4, '0') : s; };

/** Parse "755", "0755", "4755", "rwxr-xr-x", "-rwxr-xr-x", "drwxr-sr-t", "u=rwx,g=rx,o=r", "a+x" (relative to base). */
export function parseMode(text, base = 0) {
  const s = text.trim();
  if (!s) throw new Error('Enter a permission like 755, rwxr-xr-x or u=rwx,g=rx,o=r.');
  if (/^[0-7]{1,4}$/.test(s)) return { mode: parseInt(s, 8), type: null };
  if (/^0o[0-7]{1,4}$/i.test(s)) return { mode: parseInt(s.slice(2), 8), type: null };
  // ls -l style, with optional type char and trailing ACL marker (+ @ .), possibly a whole ls -l line
  const first = s.split(/\s+/)[0];
  const m = /^([-dlbcpsDw?])?([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])[+@.]?$/.exec(first);
  if (m) {
    let mode = 0;
    const part = (p, r, w, x, sp, lower, upper) => { if (p[0] === 'r') mode |= r; if (p[1] === 'w') mode |= w; if (p[2] === 'x' || p[2] === lower) mode |= x; if (p[2] === lower || p[2] === upper) mode |= sp; };
    part(m[2], 0o400, 0o200, 0o100, 0o4000, 's', 'S'); part(m[3], 0o040, 0o020, 0o010, 0o2000, 's', 'S'); part(m[4], 0o004, 0o002, 0o001, 0o1000, 't', 'T');
    return { mode, type: m[1] || null };
  }
  // symbolic clauses
  if (/^[ugoa]*[-+=][rwxXst]*(,[ugoa]*[-+=][rwxXst]*)*$/.test(s)) {
    let mode = base;
    for (const clause of s.split(',')) {
      const mm = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(clause);
      const who = mm[1] === '' || mm[1].includes('a') ? 'ugo' : mm[1];
      let bits = 0; let special = 0;
      for (const w of who) {
        const sh = { u: 6, g: 3, o: 0 }[w];
        if (mm[3].includes('r')) bits |= 4 << sh;
        if (mm[3].includes('w')) bits |= 2 << sh;
        if (mm[3].includes('x') || (mm[3].includes('X') && (mode & 0o111))) bits |= 1 << sh;
        if (mm[3].includes('s') && w === 'u') special |= 0o4000;
        if (mm[3].includes('s') && w === 'g') special |= 0o2000;
      }
      if (mm[3].includes('t')) special |= 0o1000;
      if (mm[2] === '+') mode |= bits | special;
      else if (mm[2] === '-') mode &= ~(bits | special);
      else {
        let clear = 0; for (const w of who) clear |= 7 << { u: 6, g: 3, o: 0 }[w];
        if (who.includes('u')) clear |= 0o4000; if (who.includes('g')) clear |= 0o2000;
        mode = (mode & ~clear) | bits | special;
      }
    }
    return { mode: mode & 0o7777, type: null, relative: /[-+]/.test(s) };
  }
  throw new Error(`"${s}" is not a permission I understand. Try 755, rwxr-xr-x, or u=rwx,g=rx,o=r.`);
}

/** Canonical symbolic clause form, e.g. u=rwx,g=rx,o=r (plus special bits). */
export function toClauses(mode) {
  const p = (sh, sp, ch) => `${mode & (4 << sh) ? 'r' : ''}${mode & (2 << sh) ? 'w' : ''}${mode & (1 << sh) ? 'x' : ''}${mode & sp ? ch : ''}`;
  return `u=${p(6, 0o4000, 's')},g=${p(3, 0o2000, 's')},o=${p(0, 0o1000, 't')}`;
}

export function describe(mode) {
  const who = [['Owner', 6], ['Group', 3], ['Others', 0]];
  const lines = who.map(([n, sh]) => {
    const b = (mode >> sh) & 7;
    const can = [b & 4 ? 'read' : '', b & 2 ? 'write' : '', b & 1 ? 'execute' : ''].filter(Boolean);
    return `${n} can ${can.length ? can.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'do nothing'}.`;
  });
  if (mode & 0o4000) lines.push('Setuid: runs with the owner\'s privileges.');
  if (mode & 0o2000) lines.push('Setgid: runs with the group\'s privileges; new files in a directory inherit its group.');
  if (mode & 0o1000) lines.push('Sticky bit: in a directory, only a file\'s owner can delete or rename it.');
  return lines;
}

export function warnings(mode) {
  const w = [];
  if (mode & 0o002) w.push('World-writable: anyone on the system can modify this.');
  if ((mode & 0o777) === 0o777) w.push('777 gives everyone full access. It is almost never needed.');
  if ((mode & 0o4000) && (mode & 0o022)) w.push('Setuid combined with group/other write access is a serious security risk.');
  if (!(mode & 0o400)) w.push('The owner cannot read this.');
  return w;
}

/** umask → resulting default modes for new files and directories. */
export function applyUmask(umask) {
  return { file: 0o666 & ~umask, dir: 0o777 & ~umask };
}

export const PRESETS = [
  [0o644, 'Regular file (owner writes, everyone reads)'], [0o755, 'Program or directory (everyone can run / enter)'], [0o600, 'Private file (SSH keys, secrets)'],
  [0o700, 'Private directory or script'], [0o664, 'Group-writable file'], [0o775, 'Group-writable directory'], [0o640, 'Owner writes, group reads'],
  [0o750, 'Owner full, group can enter'], [0o444, 'Read-only for everyone'], [0o400, 'Read-only, owner only (.pem keys)'], [0o1777, 'Shared temp directory (/tmp)'],
  [0o2775, 'Shared group directory (setgid)'], [0o4755, 'Setuid program'], [0o777, 'Everything for everyone (avoid)'],
];
