// One key per entry keeps separate additions from overwriting each other across tabs.
export function localEntries(prefix) {
  const changed = new EventTarget();
  function all() {
    const entries = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const entry = JSON.parse(localStorage.getItem(key));
        if (entry && prefix + entry.id === key) entries.push(entry);
      } catch { /* Ignore an unreadable entry. */ }
    }
    return entries;
  }
  function save(entry) {
    localStorage.setItem(prefix + entry.id, JSON.stringify(entry));
    changed.dispatchEvent(new Event('change'));
  }
  function remove(id) {
    localStorage.removeItem(prefix + id);
    changed.dispatchEvent(new Event('change'));
  }
  function subscribe(fn) {
    const onStorage = (event) => { if (event.key === null || event.key.startsWith(prefix)) fn(); };
    window.addEventListener('storage', onStorage);
    changed.addEventListener('change', fn);
    return () => {
      window.removeEventListener('storage', onStorage);
      changed.removeEventListener('change', fn);
    };
  }
  return { all, save, remove, subscribe };
}
