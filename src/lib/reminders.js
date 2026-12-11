import { localEntries } from './local-entries.js';

export const reminders = localEntries('ofa-reminder:');
export const dueTime = (entry) => entry.snooze || entry.scheduled;
export const byDueTime = (a, b) => dueTime(a) - dueTime(b);

export function completeReminder(entry, now = Date.now()) {
  if (entry.repeat === 'once') {
    reminders.remove(entry.id);
    return;
  }
  const next = new Date(entry.scheduled);
  const days = entry.repeat === 'weekly' ? 7 : 1;
  do { next.setDate(next.getDate() + days); } while (next.getTime() <= now);
  reminders.save({ ...entry, scheduled: next.getTime(), snooze: null });
}

// Only arm a timeout when a reminder is pending. Recheck the clock when a suspended tab wakes.
export function watchReminders(onDue) {
  let active = '';
  let timer;
  function check() {
    clearTimeout(timer);
    let entries;
    try { entries = reminders.all(); } catch { return; }
    const now = Date.now();
    let next = Infinity;
    const dueEntries = [];
    for (const entry of entries.sort(byDueTime)) {
      const due = dueTime(entry);
      if (!Number.isFinite(due)) continue;
      if (due > now) { next = Math.min(next, due); continue; }
      dueEntries.push(entry);
    }
    const signature = dueEntries.map((entry) => entry.id + '/' + dueTime(entry)).join(',');
    if (signature !== active) {
      active = signature;
      onDue(dueEntries);
      window.dispatchEvent(new Event('ofa-reminder-due'));
    }
    if (Number.isFinite(next)) timer = setTimeout(check, Math.min(next - now, 2147483647));
  }
  reminders.subscribe(check);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  check();
}
