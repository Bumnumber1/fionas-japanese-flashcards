(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const worker = location.protocol !== 'file:' && navigator.serviceWorker;
  if (worker) worker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  if (!window.CustomPracticeData || !window.GardenMaterial?.buildCustom || !window.GardenGames?.updateCustom ||
      !window.CustomPracticeActivities || !window.CustomDojoPractice || !window.KVG_DATA) {
    // A returning learner's old worker can supply last term's garden runtime
    // on the first navigation, before the new worker claims this tab.
    $('picker').hidden = true;
    $('storage-status').textContent = 'The practice games could not load. Open this page online to get the latest lesson files.';
    $('storage-status').hidden = false;
    if (worker) worker.addEventListener('controllerchange', () => location.reload(), { once: true });
    return;
  }
  const { categories, items } = window.CustomPracticeData;
  const key = 'fiona-custom-practice-y1-1-14-v1';
  const byId = new Map(items.map(item => [item.id, item]));
  let selected = new Set();
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(ids)) selected = new Set(ids.filter(id => byId.has(id)));
  } catch { /* A new session can start with an empty selection. */ }

  let kind = 'word', categoryId = 'all', shown = [];
  const collate = new Intl.Collator('ja');
  const groups = categories.map(category => ({
    ...category, items: category.items.slice().sort((a, b) =>
      collate.compare(a.read || a.jp, b.read || b.jp) || collate.compare(a.jp, b.jp))
  }));
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const quantity = (n, name) => n + ' ' + name + (n === 1 ? '' : 's');
  const forKind = () => groups.filter(group => group.items.some(item => item.kind === kind));
  const searchKey = text => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify([...selected]));
      $('storage-status').hidden = true;
    } catch {
      $('storage-status').textContent = 'Your selection is available for this visit. This browser could not save it for next time.';
      $('storage-status').hidden = false;
    }
  }
  function updateSummary() {
    let words = 0;
    for (const id of selected) if (byId.get(id).kind === 'word') words++;
    $('selection-summary').textContent = quantity(words, 'word') + ' · ' + quantity(selected.size - words, 'character') + ' selected';
    $('clear-all').disabled = $('view-games').disabled = selected.size === 0;
    $('clear-shown').disabled = !shown.some(item => selected.has(item.id));
    $('select-shown').disabled = !shown.some(item => !selected.has(item.id));
  }
  function renderCategories() {
    const current = forKind();
    const all = { id: 'all', name: 'All ' + (kind === 'word' ? 'words' : 'characters'), items: current.flatMap(group => group.items) };
    $('category-select').replaceChildren(...[all, ...current].map(group => new Option(group.name + ' (' + group.items.length + ')', group.id)));
    $('category-select').value = categoryId;
    $('categories').replaceChildren(...[all, ...current].map(group => {
      const button = node('button');
      button.type = 'button';
      button.dataset.category = group.id;
      button.setAttribute('aria-pressed', String(group.id === categoryId));
      button.append(node('span', group.name), node('span', group.items.length, 'category-count'));
      return button;
    }));
    document.querySelectorAll('[data-kind]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.kind === kind)));
  }
  function choice(item) {
    const label = node('label', undefined, 'choice');
    const glyph = node('strong', item.jp);
    glyph.lang = 'ja';
    const input = node('input');
    input.type = 'checkbox';
    input.dataset.item = item.id;
    input.checked = selected.has(item.id);
    label.append(glyph, input);
    if (item.romaji) label.append(node('small', item.romaji));
    if (item.en && item.en !== item.romaji) label.append(node('span', item.en));
    label.append(node('small', 'Lesson ' + item.week));
    return label;
  }
  function renderItems() {
    const query = searchKey($('search').value.trim());
    const sections = [];
    shown = [];
    for (const group of forKind()) {
      if (categoryId !== 'all' && group.id !== categoryId) continue;
      const matches = group.items.filter(item => (!$('selected-only').checked || selected.has(item.id)) &&
        (!query || [item.jp, item.read, item.romaji, item.en, group.name].some(value => searchKey(value).includes(query))));
      if (!matches.length) continue;
      shown.push(...matches);
      const section = node('section', undefined, 'item-group');
      const grid = node('div', undefined, 'item-grid');
      grid.append(...matches.map(choice));
      section.append(node('h3', group.name), grid);
      sections.push(section);
    }
    $('items').replaceChildren(...(sections.length ? sections : [node('p', 'No matches. Try another category or change your filters.')]));
    $('results').textContent = quantity(shown.length, kind) + ' shown';
    updateSummary();
  }
  function renderView(focus) {
    // Returning through browser history can revisit a deck that has since been cleared.
    if (location.hash === '#games' && !selected.size) history.replaceState(null, '', location.pathname + location.search);
    const games = location.hash === '#games';
    if (!games && $('garden-game-dialog').open) $('garden-game-close').click();
    $('games').hidden = !games;
    $('picker').hidden = games;
    $('view-games').hidden = games;
    $('edit-selection').hidden = !games;
    $('clear-all').hidden = games;
    if (games) {
      GardenGames.updateCustom([...selected]);
      if (focus) $('games-title').focus();
    } else if (focus) {
      document.querySelector('[data-kind][aria-pressed="true"]').focus();
    }
    if (focus) window.scrollTo(0, 0);
  }
  function chooseCategory(id) {
    categoryId = id;
    $('category-select').value = id;
    for (const other of $('categories').children) other.setAttribute('aria-pressed', String(other.dataset.category === id));
    renderItems();
  }
  $('category-select').addEventListener('change', event => chooseCategory(event.target.value));
  $('categories').addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (button) chooseCategory(button.dataset.category);
  });
  document.querySelectorAll('[data-kind]').forEach(button => button.addEventListener('click', () => {
    kind = button.dataset.kind;
    categoryId = 'all';
    $('search').value = '';
    renderCategories(); renderItems();
  }));
  $('items').addEventListener('change', event => {
    const id = event.target.dataset.item;
    if (!byId.has(id)) return;
    if (event.target.checked) selected.add(id); else selected.delete(id);
    save();
    if ($('selected-only').checked) renderItems(); else updateSummary();
  });
  $('search').addEventListener('input', renderItems);
  $('selected-only').addEventListener('change', renderItems);
  $('select-shown').addEventListener('click', () => { shown.forEach(item => selected.add(item.id)); save(); renderItems(); });
  $('clear-shown').addEventListener('click', () => { shown.forEach(item => selected.delete(item.id)); save(); renderItems(); });
  $('clear-all').addEventListener('click', () => { selected.clear(); save(); renderItems(); });
  $('view-games').addEventListener('click', () => { if (selected.size) location.hash = 'games'; });
  $('edit-selection').addEventListener('click', () => { location.hash = 'selection'; });
  window.addEventListener('hashchange', () => renderView(true));
  renderCategories(); renderItems(); renderView(false);
})();
