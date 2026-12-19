(() => {
  'use strict';
  const el = (selector) => document.querySelector(selector);
  const root = document.documentElement;
  const theme = el('#theme');

  function updateTheme() {
    const label = root.dataset.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    theme.title = label;
    theme.setAttribute('aria-label', label);
  }
  updateTheme();
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('http-guide-theme', root.dataset.theme); } catch {}
    updateTheme();
  });

  const params = new URLSearchParams(location.search);
  let active = /^[1-5]xx$/.test(params.get('class')) ? params.get('class') : 'all';
  let descending = params.get('sort') === 'desc';
  const initialQuery = params.get('q') || '';
  function stateSearch(q) {
    const next = new URLSearchParams();
    if (active !== 'all') next.set('class', active);
    if (q) next.set('q', q);
    if (descending) next.set('sort', 'desc');
    return next.size ? '?' + next.toString() : '';
  }

  const input = el('#query');
  if (!input) {
    const suffix = stateSearch(initialQuery);
    const back = el('[data-back]');
    for (const link of document.querySelectorAll('[data-back], .adjacent')) {
      link.setAttribute('href', link.getAttribute('href') + suffix);
    }
    if (suffix) back.lastChild.textContent = ' Back to results';
    back.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      try {
        const position = JSON.parse(sessionStorage.getItem('http-guide-entry'));
        if (position?.search === suffix) sessionStorage.setItem('http-guide-restore', JSON.stringify(position));
      } catch {}
    });
    let timer;
    const copy = el('#copy');
    const copyLabel = copy.querySelector('span');
    copy.addEventListener('click', async () => {
      const url = new URL(location.href);
      url.hash = '';
      url.search = '';
      try {
        await navigator.clipboard.writeText(url.href);
        copyLabel.textContent = 'Copied!';
        clearTimeout(timer);
        timer = setTimeout(() => { copyLabel.textContent = 'Copy link'; }, 2000);
      } catch {
        const field = document.createElement('input');
        field.value = url.href;
        field.readOnly = true;
        field.setAttribute('aria-label', 'Copy this page address');
        field.className = 'address';
        copy.replaceWith(field);
        field.select();
      }
    });
    return;
  }

  const group = [...document.querySelectorAll('button[data-class]')];
  const clear = el('#clear-query');
  const reset = el('#reset');
  const count = el('#count');
  const body = el('#rows');
  const empty = el('#empty');
  const table = el('table');
  const sort = el('#sort');
  const explain = el('#explain');
  const note = el('#cache-note');
  const tidy = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[-‐‑]/g, ' ').replace(/\s+/g, ' ').trim();
  const records = [...body.rows].map(row => {
    const link = row.querySelector('a[data-entry]');
    const code = row.dataset.code;
    const fields = [code, link.textContent, row.querySelector('.family').textContent];
    const sample = document.createElement('span');
    sample.className = 'match-sample';
    sample.textContent = row.dataset.usage;
    sample.hidden = true;
    link.after(sample);
    return {row, link, code, sample, labels: tidy(fields.join(' ')), usage: tidy(row.dataset.usage)};
  });
  let renderedDescending = false;

  function showNote(visible) {
    note.hidden = !visible;
    explain.setAttribute('aria-expanded', String(visible));
  }

  function refresh() {
    const term = tidy(input.value);
    const suffix = stateSearch(input.value);
    const changed = suffix !== '';
    if (renderedDescending !== descending) {
      records.reverse();
      body.append(...records.map(r => r.row));
      renderedDescending = descending;
    }
    const order = descending ? 'descending' : 'ascending';
    el('#order').setAttribute('aria-sort', order);
    sort.title = descending ? 'Sort by code, ascending' : 'Sort by code, descending';
    let total = 0;
    for (const item of records) {
      const inClass = active === 'all' || active[0] === item.code[0];
      const labelMatch = item.labels.includes(term);
      const usageMatch = !/^\d{1,3}$/.test(term) && item.usage.includes(term);
      const on = inClass && (labelMatch || usageMatch);
      item.row.hidden = !on;
      item.sample.hidden = !(on && usageMatch && !labelMatch);
      if (on) {
        item.link.setAttribute('href', item.code + '/' + suffix);
        total++;
      }
    }
    for (const button of group) {
      button.setAttribute('aria-pressed', String(button.dataset.class === active));
    }
    count.textContent = total + (total === 1 ? ' code' : ' codes');
    empty.hidden = total !== 0;
    table.hidden = total === 0;
    clear.hidden = !input.value;
    el('kbd').hidden = Boolean(input.value);
    reset.hidden = !changed;
    if (location.search !== suffix) {
      try { history.replaceState(null, '', location.pathname + suffix); } catch {}
    }
    showNote(false);
  }

  function clearQuery() {
    input.value = '';
    refresh();
    input.focus({preventScroll: true});
  }
  function resetAll() {
    active = 'all';
    descending = false;
    clearQuery();
  }
  input.value = initialQuery;
  input.addEventListener('input', refresh);
  clear.addEventListener('click', clearQuery);
  reset.addEventListener('click', resetAll);
  empty.querySelector('button').addEventListener('click', resetAll);
  for (const button of group) {
    button.addEventListener('click', () => {
      active = button.dataset.class;
      refresh();
    });
  }
  sort.addEventListener('click', () => {
    descending = !descending;
    refresh();
  });
  explain.addEventListener('click', () => showNote(note.hidden));
  function dismissOutside(e) {
    if (!note.hidden && !note.contains(e.target) && !explain.contains(e.target)) showNote(false);
  }
  document.addEventListener('click', dismissOutside);
  document.addEventListener('focusin', dismissOutside);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && !note.hidden) {
      showNote(false);
      explain.focus();
    } else if (event.key === '/' && event.target !== input) {
      event.preventDefault();
      input.focus();
      input.select();
    } else if (event.key === 'Escape' && event.target === input) {
      event.preventDefault();
      clearQuery();
    } else if (event.key === 'Enter' && event.target === input && empty.hidden) {
      records.find(record => !record.row.hidden)?.link.click();
    }
  });
  body.addEventListener('click', event => {
    const link = event.target.closest('[data-entry]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    try {
      const position = {search: location.search, y: scrollY, code: link.closest('tr').dataset.code};
      sessionStorage.setItem('http-guide-entry', JSON.stringify(position));
    } catch {}
  });
  refresh();
  window.addEventListener('pageshow', e => {
    if (e.persisted) refresh();
    try {
      const position = JSON.parse(sessionStorage.getItem('http-guide-restore'));
      sessionStorage.removeItem('http-guide-restore');
      if (position?.search === location.search) {
        const match = records.find(r => r.code === position.code);
        if (match && !match.row.hidden) {
          window.scrollTo(0, position.y);
          match.link.focus({preventScroll: true});
        }
      }
    } catch {}
  });
})();
