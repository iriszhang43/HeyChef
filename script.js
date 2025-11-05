/* =========================
   Modal
========================= */
const modal = document.getElementById('modal');
const closeBtns = [document.getElementById('closeModal'), document.getElementById('dialogClose')];

function openModal() {
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}
function closeModal() {
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
} closeBtns.forEach(btn => btn?.addEventListener('click', closeModal));
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// Footer year
document.getElementById('year').textContent = new Date().getFullYear();

/* =========================
   DOM refs
========================= */
const API = 'https://www.themealdb.com/api/json/v1/1';
const grid = document.getElementById('grid');
const statusWrap = document.getElementById('status');
const statusBanner = document.getElementById('statusBanner');
const ingredientsInput = document.getElementById('ingredients');
const chipsRow = document.getElementById('chips');

const areaSelect = document.getElementById('areaSelect');
const categorySelect = document.getElementById('categorySelect');
const searchBtn = document.getElementById('searchBtn');
const clearBtn = document.getElementById('clearBtn');
const randomBtn = document.getElementById('randomSearchBtn');

/* =========================
   Autocomplete (Ingredients)
========================= */
const ac = document.getElementById('autocomplete');

let AC_ITEMS = [];        // current rendered suggestions
let acOpen = false;
let acActiveIndex = -1;   // keyboard focus

// Make sure we have the ingredient index (reuses your helper)
async function ensureACIndex() {
  await ensureIngredientsIndex();
  // ING_INDEX is [{ raw, norm }, ...]
}

// Basic matcher: prefix gets priority; fallback to substring
function matchIngredients(query, limit = 8) {
  if (!query) return [];
  const q = query.trim().toLowerCase();
  if (!q) return [];

  // Prefer startsWith, then includes
  const starts = [];
  const contains = [];
  for (const ent of ING_INDEX) {
    if (ent.norm.startsWith(q)) starts.push(ent);
    else if (ent.norm.includes(q)) contains.push(ent);
    if (starts.length >= limit) break; // enough top-priority
  }
  const combined = starts.concat(contains).slice(0, limit);

  // Deduplicate by .raw
  const seen = new Set();
  const deduped = [];
  for (const ent of combined) {
    if (!seen.has(ent.raw)) {
      deduped.push(ent);
      seen.add(ent.raw);
    }
  }
  return deduped;
}

// Render dropdown just under the input, sized to match it
function positionAutocomplete() {
  if (!ingredientsInput || !ac) return;
  const r = ingredientsInput.getBoundingClientRect();
  const parentR = ingredientsInput.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };

  // Position relative to offsetParent (since .searchbar is position:relative)
  const left = r.left - parentR.left;
  const top = r.bottom - parentR.top; // just under input

  ac.style.left = `${left}px`;
  ac.style.top = `${top}px`;
  ac.style.width = `${r.width}px`;
}

function openAutocomplete() {
  if (acOpen) return;
  positionAutocomplete();
  ac.classList.add('open');
  acOpen = true;
}

function closeAutocomplete() {
  if (!acOpen) return;
  ac.classList.remove('open');
  acOpen = false;
  acActiveIndex = -1;
}

function renderAutocomplete(items) {
  AC_ITEMS = items || [];
  if (!AC_ITEMS.length) {
    closeAutocomplete();
    ac.innerHTML = '';
    return;
  }

  const html = AC_ITEMS.map((ent, i) =>
    `<div class="autocomplete-item" role="option" data-index="${i}" aria-selected="${i === acActiveIndex ? 'true' : 'false'}">${ent.raw}</div>`
  ).join('');

  ac.innerHTML = html;
  openAutocomplete();
}

// Select a suggestion → add chip + clear input + run search
function selectAC(index) {
  const ent = AC_ITEMS[index];
  if (!ent) return;

  // Use your token format (underscores); also handle spaces
  const token = ent.raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (!currentTokens.has(token)) currentTokens.add(token);

  renderChips();
  ingredientsInput.value = '';     // clear input
  closeAutocomplete();
  runCombinedSearch();             // immediately search (feel free to remove if you prefer manual "Find")
}

// Mouse interactions
ac.addEventListener('mousedown', (e) => {
  // Prevent input losing focus before we handle click
  e.preventDefault();
  const item = e.target.closest('.autocomplete-item');
  if (!item) return;
  const idx = Number(item.getAttribute('data-index'));
  selectAC(idx);
});

// Keep dropdown aligned on resize/scroll
window.addEventListener('resize', () => { if (acOpen) positionAutocomplete(); });
window.addEventListener('scroll', () => { if (acOpen) positionAutocomplete(); }, true);

// Close when clicking outside
document.addEventListener('click', (e) => {
  if (acOpen && !ac.contains(e.target) && e.target !== ingredientsInput) closeAutocomplete();
});

// Input typing → show suggestions
let acDebounce;
ingredientsInput.addEventListener('input', async () => {
  clearTimeout(acDebounce);
  acDebounce = setTimeout(async () => {
    await ensureACIndex();
    const q = ingredientsInput.value;
    if (!q) { closeAutocomplete(); ac.innerHTML = ''; return; }
    const matches = matchIngredients(q, 10);
    renderAutocomplete(matches);
    acActiveIndex = matches.length ? 0 : -1;
    // Re-sync aria-selected for first item
    ac.querySelectorAll('.autocomplete-item').forEach((el, i) => {
      el.setAttribute('aria-selected', i === acActiveIndex ? 'true' : 'false');
    });
    positionAutocomplete();
  }, 80);
});

// Keyboard handling while typing in input
ingredientsInput.addEventListener('keydown', (e) => {
  if (!acOpen) return;

  const max = AC_ITEMS.length;
  if (!max) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    acActiveIndex = (acActiveIndex + 1) % max;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    acActiveIndex = (acActiveIndex - 1 + max) % max;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (acActiveIndex >= 0) selectAC(acActiveIndex);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeAutocomplete();
    return;
  } else {
    return; // other keys go through
  }

  // Update highlight
  ac.querySelectorAll('.autocomplete-item').forEach((el, i) => {
    el.setAttribute('aria-selected', i === acActiveIndex ? 'true' : 'false');
    if (i === acActiveIndex) {
      // ensure into view
      el.scrollIntoView({ block: 'nearest' });
    }
  });
});


// Paging state for grid results
const PAGE_SIZE = 12;
let CURRENT_RESULTS = [];
let cursor = 0;

const loadMoreWrap = document.getElementById('loadMoreWrap');
const loadMoreBtn = document.getElementById('loadMoreBtn');

function toggleLoadMore(show) {
  if (!loadMoreWrap) return;
  loadMoreWrap.style.display = show ? 'block' : 'none';
}

// Append-or-replace renderer: reuse your renderGrid, but allow append mode
function renderGridAppend(meals) {
  if (!grid) return;
  if (!meals || !meals.length) return;

  // Build the same markup your renderGrid uses
  const markup = meals.map(m => `
    <div class="card">
      <img src="${m.strMealThumb}" alt="${m.strMeal}" />
      <div class="body">
        <h3>${m.strMeal}</h3>
        <div class="meta" data-meal-id="${m.idMeal}">${metaLabel(m)}</div>
        <div class="actions">
          <button class="btn ghost" data-id="${m.idMeal}" aria-haspopup="dialog">Details</button>
        </div>
      </div>
    </div>
  `).join('');

  grid.insertAdjacentHTML('beforeend', markup);

  // Backfill area/category for any items missing them
  const needDetails = meals.filter(m => !m.strArea || !m.strCategory).map(m => m.idMeal);
  if (needDetails.length) {
    needDetails.forEach(async (id) => {
      try {
        const meal = await fetchDetails(id);
        const el = grid.querySelector(`.meta[data-meal-id="${id}"]`);
        if (el) el.textContent = meal ? metaLabel(meal) : 'Unknown';
      } catch {
        const el = grid.querySelector(`.meta[data-meal-id="${id}"]`);
        if (el) el.textContent = 'Unknown';
      }
    });
  }

  // Bind details to all buttons (cheap & simple)
  grid.querySelectorAll('[data-id]').forEach(btn => {
    if (btn._boundDetails) return; // prevent double bind
    btn._boundDetails = true;
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      try {
        setBusy(true);
        const meal = await fetchDetails(id);
        if (!meal) { setStatus('error', 'Couldn’t load recipe.'); return; }
        document.getElementById('dialogTitle').textContent = meal.strMeal || 'Recipe';
        document.getElementById('dialogImg').src = meal.strMealThumb || '';
        document.getElementById('dialogMeta').textContent =
          `${meal.strArea || 'Unknown'} • ${meal.strCategory || 'Recipe'}`;
        document.getElementById('dialogIngredients').innerHTML = Array.from({ length: 20 }, (_, i) => {
          const ing = meal[`strIngredient${i + 1}`], mea = meal[`strMeasure${i + 1}`];
          return ing && ing.trim() ? `<li>${[ing, mea].filter(Boolean).join(' — ')}</li>` : '';
        }).filter(Boolean).join('');
        document.getElementById('dialogInstructions').textContent =
          meal.strInstructions || 'No instructions provided.';
        const yt = document.getElementById('dialogYoutube'); yt.href = meal.strYoutube || '#';

        // Reset scroll to top of dialog + content
        const dlg = document.querySelector('#modal .dialog');
        const contentPane = document.getElementById('dialogContent');
        if (dlg) dlg.scrollTop = 0;
        if (contentPane) contentPane.scrollTop = 0;
        document.getElementById('dialogTitle')?.focus?.();

        openModal();
      } catch (err) {
        console.error(err); setStatus('error', 'Couldn’t load recipe details.');
      } finally { setBusy(false); }
    });
  });
}

// Show next page (append)
function appendPage() {
  const next = CURRENT_RESULTS.slice(cursor, cursor + PAGE_SIZE);

  if (cursor === 0) {
    grid.innerHTML = ''; // first page clears
    clearStatus();
  }

  renderGridAppend(next);
  cursor += next.length;

  // Update the status to reflect how many are shown now
  const total = CURRENT_RESULTS.length;
  if (cursor >= total) {
    setStatus('info', `Showing all ${total} recipes.`);
  } else {
    setStatus('info', `Showing ${cursor} of ${total} recipes. Click “Load more” for more.`);
  }

  toggleLoadMore(cursor < total);
}


// Replace results & start at page 1
function setResults(list) {
  CURRENT_RESULTS = Array.isArray(list) ? list : [];
  cursor = 0;
  if (!CURRENT_RESULTS.length) {
    grid.innerHTML = '';
    toggleLoadMore(false);
    return;
  }
  appendPage();
}

// Wire the button
loadMoreBtn?.addEventListener('click', appendPage);


/* =========================
   Status helpers
========================= */
function setStatus(type, html) {
  if (!statusWrap || !statusBanner) return;
  statusWrap.style.display = 'block';
  statusBanner.className = 'banner ' + (type === 'error' ? 'error' : 'info');
  statusBanner.innerHTML = html;
}
function clearStatus() {
  if (!statusWrap || !statusBanner) return;
  statusWrap.style.display = 'none';
  statusBanner.textContent = '';
}
function setBusy(b) { grid?.setAttribute('aria-busy', b ? 'true' : 'false'); }

/* =========================
   API helpers
========================= */
async function listAreas() {
  const res = await fetch(`${API}/list.php?a=list`);
  if (!res.ok) throw new Error('Failed areas');
  const data = await res.json();
  return (data.meals || []).map(m => m.strArea).filter(Boolean);
}
async function listIngredients() {
  const res = await fetch(`${API}/list.php?i=list`);
  if (!res.ok) throw new Error('Failed ingredients');
  const data = await res.json();
  return (data.meals || []).map(m => ({ raw: m.strIngredient, norm: (m.strIngredient || '').trim().toLowerCase() })).filter(x => x.raw);
}
async function fetchByArea(area) {
  const res = await fetch(`${API}/filter.php?a=${encodeURIComponent(area)}`);
  if (!res.ok) throw new Error('Failed area filter');
  const data = await res.json();
  return data.meals || [];
}
async function fetchDetails(idMeal) {
  const res = await fetch(`${API}/lookup.php?i=${encodeURIComponent(idMeal)}`);
  if (!res.ok) throw new Error('Failed details');
  const data = await res.json();
  return (data.meals && data.meals[0]) || null;
}
async function fetchRandom() {
  const res = await fetch(`${API}/random.php`);
  if (!res.ok) throw new Error('Failed random');
  const data = await res.json();
  return (data.meals && data.meals[0]) || null;
}
async function fetchByFirstLetter(letter) {
  const res = await fetch(`${API}/search.php?f=${encodeURIComponent(letter)}`);
  if (!res.ok) throw new Error('Failed initial fetch');
  const data = await res.json();
  return data.meals || [];
}
async function listCategories() {
  const res = await fetch(`${API}/categories.php`);
  if (!res.ok) throw new Error('Failed categories');
  const data = await res.json();
  return (data.categories || []).map(c => c.strCategory).filter(Boolean);
}

async function fetchByCategory(category) {
  const res = await fetch(`${API}/filter.php?c=${encodeURIComponent(category)}`);
  if (!res.ok) throw new Error('Failed category filter');
  const data = await res.json();
  return data.meals || [];
}

function intersectById(lists) {
  if (!lists.length) return [];
  if (lists.length === 1) return lists[0];

  const sets = lists.map(arr => new Set(arr.map(m => m.idMeal)));
  const commonIds = lists[0].filter(m => sets.every(s => s.has(m.idMeal))).map(m => m.idMeal);
  const byId = new Map();
  lists.forEach(arr => arr.forEach(m => { if (commonIds.includes(m.idMeal) && !byId.has(m.idMeal)) byId.set(m.idMeal, m); }));
  return [...byId.values()];
}

/* =========================
   Ingredient chips (state + UI)
========================= */
const currentTokens = new Set();

function tokenize(raw) {
  const tokens = (raw || '')
    .split(/[,\s]+/)
    .map(s => s.trim().replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''))
    .filter(Boolean)
    .filter(w => !/^(and|&|with)$/i.test(w))
    .map(t => t.toLowerCase().replace(/\s+/g, '_'));
  return [...new Set(tokens)];
}

async function renderChips() {
  if (!chipsRow) return;
  const tokens = [...currentTokens];
  if (!tokens.length) { chipsRow.innerHTML = ''; return; }

  // Make sure index/lookup is ready
  await ensureIngredientsIndex();

  chipsRow.innerHTML = tokens.map(t => {
    const label = displayForToken(t);
    // Basic escape for safety
    const safe = label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `
      <button class="chip chip-toggle" data-token="${t}" aria-pressed="true" title="Remove ${safe}">
        ${safe}
      </button>
    `;
  }).join('');
}


chipsRow?.addEventListener('click', async (e) => {
  const btn = e.target.closest('.chip-toggle');
  if (!btn) return;
  const tok = btn.getAttribute('data-token'); if (!tok) return;
  currentTokens.delete(tok);
  renderChips();
  await runCombinedSearch();
});

/* =========================
   Multi-ingredient AND
========================= */
function toPlural(w) {
  if (/\b(leaf|loaf)\b/i.test(w)) return w.replace(/(leaf|loaf)$/i, (m) => m.toLowerCase() === 'leaf' ? 'leaves' : 'loaves');
  if (/(s|x|z|ch|sh)$/i.test(w)) return w + 'es';
  if (/[aeiou]y$/i.test(w)) return w + 's';
  if (/y$/i.test(w)) return w.slice(0, -1) + 'ies';
  return w + 's';
}
function toSingular(w) {
  if (/ies$/i.test(w)) return w.slice(0, -3) + 'y';
  if (/(ches|shes|xes|zes|ses)$/i.test(w)) return w.slice(0, -2);
  if (/s$/i.test(w)) return w.slice(0, -1);
  return w;
}

const ALIASES = {
  scallion: ['scallion', 'scallions', 'spring onion', 'spring onions', 'green onion', 'green onions'],
  cilantro: ['cilantro', 'coriander', 'fresh coriander'],
  coriander: ['coriander', 'cilantro', 'fresh coriander'],
  bell_pepper: ['bell pepper', 'bell peppers', 'capsicum'],
  oyster: ['oyster', 'oysters', 'oyster sauce'],
  beef: ['beef', 'beef steak', 'beef stock'],
  chili: ['chili', 'chilli', 'chili pepper', 'chilli pepper', 'red pepper'],
  chicken: ['chicken', 'chicken breast', 'chicken thighs', 'chicken stock', 'chicken broth']
};

let ING_INDEX = null;
// After: let ING_INDEX = null;
let ING_DISPLAY = null;

async function ensureIngredientsIndex() {
  if (!ING_INDEX) {
    ING_INDEX = await listIngredients(); // [{ raw, norm }]
    // Build a quick lookup: "green onion" -> "Green Onions" (API raw)
    ING_DISPLAY = new Map(ING_INDEX.map(ent => [ent.norm, ent.raw]));
  }
}

// Title Case fallback
function titleCase(s) {
  return s.replace(/\b\w/g, c => c.toUpperCase());
}

// Sync lookup for chip label
function displayForToken(token) {
  const key = token.replace(/_/g, ' ').trim().toLowerCase();
  if (ING_DISPLAY && ING_DISPLAY.has(key)) return ING_DISPLAY.get(key);
  return titleCase(key);
}

async function fetchMealsAND(tokens) {
  await ensureIngredientsIndex();
  const toApi = (t) => t.replace(/_/g, ' ').trim();

  function expandToOfficialNames(rawToken) {
    const base = toApi(rawToken).toLowerCase();
    const variants = new Set([base, toPlural(base), toSingular(base)]);
    const aliasKey = rawToken.toLowerCase();
    if (ALIASES[aliasKey]) ALIASES[aliasKey].forEach(v => variants.add(v.toLowerCase()));
    const official = new Set();
    for (const v of variants) {
      ING_INDEX.forEach(ent => { if (ent.norm.includes(v)) official.add(ent.raw); });
    }
    if (official.size === 0) official.add(base);
    return [...official];
  }

  async function unionForToken(rawToken) {
    const names = expandToOfficialNames(rawToken);
    const requests = names.map(async (name) => {
      const url = `${API}/filter.php?i=${encodeURIComponent(name)}`;
      const res = await fetch(url); if (!res.ok) return [];
      const data = await res.json(); return data.meals || [];
    });
    const lists = await Promise.all(requests);
    const byId = new Map();
    for (const arr of lists) for (const m of arr) if (!byId.has(m.idMeal)) byId.set(m.idMeal, m);
    return [...byId.values()];
  }

  const perToken = [];
  for (const t of tokens.map(x => x.trim()).filter(Boolean)) {
    const list = await unionForToken(t);
    if (!list.length) return [];
    perToken.push(list);
  }

  const need = perToken.length;
  const countById = new Map();
  const keepOne = new Map();
  for (const arr of perToken) {
    for (const m of arr) {
      countById.set(m.idMeal, (countById.get(m.idMeal) || 0) + 1);
      if (!keepOne.has(m.idMeal)) keepOne.set(m.idMeal, m);
    }
  }
  const out = [];
  for (const [id, count] of countById.entries()) if (count === need) out.push(keepOne.get(id));
  return out;
}

function metaLabel(m) {
  const parts = [];
  if (m?.strArea) parts.push(m.strArea);
  if (m?.strCategory) parts.push(m.strCategory);
  return parts.join(' • ') || 'Loading…';
}


/* =========================
   Rendering
========================= */
function renderGrid(meals) {
  if (!grid) return;
  if (!meals || !meals.length) { grid.innerHTML = ''; return; }
  clearStatus();

  grid.innerHTML = meals.map(m => `
    <div class="card">
      <img src="${m.strMealThumb}" alt="${m.strMeal}" />
      <div class="body">
        <h3>${m.strMeal}</h3>
        <div class="meta" data-meal-id="${m.idMeal}">${metaLabel(m)}</div>
        <div class="actions">
          <button class="btn ghost" data-id="${m.idMeal}" aria-haspopup="dialog">Details</button>
        </div>
      </div>
    </div>
  `).join('');

  // Backfill area + category for items missing either
  const needDetails = meals
    .filter(m => !m.strArea || !m.strCategory)
    .map(m => m.idMeal);

  if (needDetails.length) {
    needDetails.forEach(async (id) => {
      try {
        const meal = await fetchDetails(id);
        const el = grid.querySelector(`.meta[data-meal-id="${id}"]`);
        if (el) el.textContent = meal ? metaLabel(meal) : 'Unknown';
      } catch {
        const el = grid.querySelector(`.meta[data-meal-id="${id}"]`);
        if (el) el.textContent = 'Unknown';
      }
    });
  }

  // Bind details (unchanged)
  grid.querySelectorAll('[data-id]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      try {
        setBusy(true);
        const meal = await fetchDetails(id);
        if (!meal) { setStatus('error', 'Couldn’t load recipe.'); return; }
        document.getElementById('dialogTitle').textContent = meal.strMeal || 'Recipe';
        document.getElementById('dialogImg').src = meal.strMealThumb || '';
        document.getElementById('dialogMeta').textContent =
          `${meal.strArea || 'Unknown'} • ${meal.strCategory || 'Recipe'}`;
        document.getElementById('dialogIngredients').innerHTML = Array.from({ length: 20 }, (_, i) => {
          const ing = meal[`strIngredient${i + 1}`], mea = meal[`strMeasure${i + 1}`];
          return ing && ing.trim() ? `<li>${[ing, mea].filter(Boolean).join(' — ')}</li>` : '';
        }).filter(Boolean).join('');
        document.getElementById('dialogInstructions').textContent =
          meal.strInstructions || 'No instructions provided.';
        const yt = document.getElementById('dialogYoutube'); yt.href = meal.strYoutube || '#';
        const dlg = document.querySelector('#modal .dialog');
        const contentPane = document.getElementById('dialogContent');
        if (dlg) dlg.scrollTop = 0;
        if (contentPane) contentPane.scrollTop = 0;
        document.getElementById('dialogTitle')?.focus?.();

        openModal();
      } catch (err) {
        console.error(err); setStatus('error', 'Couldn’t load recipe details.');
      } finally { setBusy(false); }
    });
  });
}



/* =========================
   Starter “Discover” grid
========================= */
function dedupeMeals(list) { const map = new Map(); list.forEach(m => map.set(m.idMeal, m)); return Array.from(map.values()); }
function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
async function seedInitialGrid() {
  try {
    setBusy(true);
    setStatus('info', 'Discovering recipes for you…');

    const letters = ['a', 'b', 'c', 'd', 'e'];
    const batches = await Promise.all(letters.map(l => fetchByFirstLetter(l)));
    let meals = dedupeMeals(batches.flat());

    if (meals.length === 0) {
      const randoms = await Promise.all(Array.from({ length: 12 }, fetchRandom)); // grab a few more
      meals = randoms.filter(Boolean);
    }

    // Shuffle for variety
    const pick = shuffle(meals);
    setResults(pick);
    setStatus('info', `Showing ${Math.min(PAGE_SIZE, pick.length)} of ${pick.length} recipes.`);
  } catch (e) {
    console.warn(e); setStatus('error', 'Couldn’t load starter recipes.');
    setResults([]); // also hides Load more
  } finally { setBusy(false); }
}


/* =========================
   Combined search (Ingredients ∩ Area)
========================= */
async function runCombinedSearch() {
  try {
    setBusy(true); clearStatus();
    const tokens = [...currentTokens];
    const area = areaSelect?.value || '';
    const category = categorySelect?.value || '';

    if (!tokens.length && !area && !category) {
      await seedInitialGrid();
      return;
    }

    const byIngredients = tokens.length ? await fetchMealsAND(tokens) : null;
    const byArea = area ? await fetchByArea(area) : null;
    const byCategory = category ? await fetchByCategory(category) : null;

    const lists = [byIngredients, byArea, byCategory].filter(Boolean);
    const candidates = intersectById(lists);

    if (!candidates.length) {
      setResults([]);
      setStatus('info', 'No recipes found. Try fewer ingredients or a different filter.');
      return;
    }
    setResults(candidates);
    setStatus('info', `Showing ${Math.min(PAGE_SIZE, candidates.length)} of ${candidates.length} results.`);
  } catch (err) {
    console.error(err); setStatus('error', 'Search failed. Please try again.');
    setResults([]);
  } finally { setBusy(false); }
}



/* =========================
   Controls wiring
========================= */
async function populateCategories() {
  if (!categorySelect) return;
  try {
    const cats = await listCategories();
    // Optional: put a few common ones first
    const priority = new Set(['Beef', 'Chicken', 'Dessert', 'Lamb', 'Miscellaneous', 'Pasta', 'Pork', 'Seafood', 'Side', 'Starter', 'Vegan', 'Vegetarian', 'Breakfast', 'Goat']);
    const top = cats.filter(c => priority.has(c));
    const rest = cats.filter(c => !priority.has(c)).sort();
    [...top, ...rest].forEach(c => {
      const opt = document.createElement('option'); opt.value = c; opt.textContent = c; categorySelect.appendChild(opt);
    });
  } catch (e) { console.warn('Failed to load categories', e); }
}

async function populateAreas() {
  if (!areaSelect) return;
  try {
    const areas = await listAreas();
    const priority = new Set(['American', 'Italian', 'Chinese', 'Japanese', 'Indian', 'Mexican', 'French', 'Spanish', 'Thai', 'Mediterranean']);
    const top = areas.filter(a => priority.has(a));
    const rest = areas.filter(a => !priority.has(a)).sort();
    [...top, ...rest].forEach(a => {
      const opt = document.createElement('option'); opt.value = a; opt.textContent = a; areaSelect.appendChild(opt);
    });
  } catch (e) { console.warn('Failed to load areas', e); }
}

searchBtn?.addEventListener('click', async () => {
  const newTokens = tokenize(ingredientsInput?.value || '');
  newTokens.forEach(t => { if (currentTokens.has(t)) currentTokens.delete(t); else currentTokens.add(t); });
  if (ingredientsInput) ingredientsInput.value = '';
  renderChips();
  await runCombinedSearch();
});

ingredientsInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); searchBtn?.click(); }
});

areaSelect?.addEventListener('change', async () => { await runCombinedSearch(); });
categorySelect?.addEventListener('change', async () => { await runCombinedSearch(); });

clearBtn?.addEventListener('click', async () => {
  if (ingredientsInput) ingredientsInput.value = '';
  currentTokens.clear();
  renderChips();
  if (areaSelect) areaSelect.value = '';
  if (categorySelect) categorySelect.value = '';   // reset category too
  await seedInitialGrid();
});

randomBtn?.addEventListener('click', async () => {
  try {
    setBusy(true); clearStatus();
    const meal = await fetchRandom();
    if (!meal) { setStatus('error', 'Could not fetch a random recipe.'); return; }
    setResults([{
      idMeal: meal.idMeal,
      strMeal: meal.strMeal,
      strMealThumb: meal.strMealThumb,
      strArea: meal.strArea,
      strCategory: meal.strCategory
    }]);
  } catch (e) { setStatus('error', 'Randomize failed. Try again.'); }
  finally { setBusy(false); }
});



/* =========================
   Init
========================= */
setStatus('info', 'Type ingredients and click <strong>Find</strong> or choose a cuisine to begin.');
populateAreas();
populateCategories(); // <— add this line
renderChips();
seedInitialGrid();