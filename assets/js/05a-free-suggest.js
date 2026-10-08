/*
  05a-free-suggest.js
  Cross-platform free-text suggestions for locations and regions.
  Native <datalist> is inconsistent on iOS Safari (often showing only a few
  options), so these inputs use an app-controlled list while still accepting
  any text the user enters.
*/

const FreeSuggest = {
  valuesFor(input) {
    const source = input?.dataset?.freeSuggest || 'locations';
    let values = source === 'regions'
      ? Utils.knownRegions()
      : source === 'homePorts'
        ? Utils.knownHomePorts()
        : Utils.knownLocations();
    const exclude = Utils.locationKey(input?.dataset?.freeSuggestExclude || '');
    if (exclude) values = values.filter(value => Utils.locationKey(value) !== exclude);
    return values;
  },

  metaFor(input, value) {
    const source = input?.dataset?.freeSuggest || 'locations';
    if (source !== 'locations') return { isShip:false, label:'' };
    const key = Utils.locationKey(value);
    if (!key) return { isShip:false, label:'' };
    const ship = (state.ships || []).find(row => {
      if (Utils.locationKey(row?.name) !== key) return false;
      return typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(row);
    });
    return ship ? { isShip:true, label:'Ship' } : { isShip:false, label:'' };
  },

  ranked(values, query) {
    const q = Utils.tidyLocation(query).toLowerCase();
    if (!q) return values.slice();
    const terms = q.split(/\s+/).filter(Boolean);
    return values
      .filter(value => {
        const text = String(value || '').toLowerCase();
        return terms.every(term => text.includes(term));
      })
      .sort((a, b) => {
        const aa = String(a).toLowerCase();
        const bb = String(b).toLowerCase();
        const score = text => text === q ? 0 : text.startsWith(q) ? 1 : text.split(/\s+/).some(part => part.startsWith(q)) ? 2 : 3;
        return score(aa) - score(bb) || aa.localeCompare(bb);
      });
  },

  bind(root = document) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('input[data-free-suggest]').forEach(input => FreeSuggest.bindInput(input));
  },

  bindInput(input) {
    if (!input || input._freeSuggestBound) return;
    input._freeSuggestBound = true;

    let wrap = input.parentElement;
    if (!wrap?.classList?.contains('free-suggest-wrap')) {
      wrap = document.createElement('div');
      wrap.className = 'free-suggest-wrap';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
    }
    wrap.querySelectorAll('.free-suggest-list').forEach(old => old.remove());
    wrap.classList.remove('free-suggest-up');

    const list = document.createElement('div');
    const listId = `free-suggest-${input.id || Utils.uid('input')}`;
    list.id = listId;
    list.className = 'free-suggest-list';
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    wrap.appendChild(list);

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', listId);
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('spellcheck', 'false');

    let matches = [];
    let activeIndex = -1;
    let closeTimer = 0;

    const sourceLabel = () => input.dataset.freeSuggest === 'regions'
      ? 'regions'
      : input.dataset.freeSuggest === 'homePorts'
        ? 'home ports'
        : 'locations';
    const buttons = () => Array.from(list.querySelectorAll('.free-suggest-option'));

    const setActive = index => {
      const opts = buttons();
      if (!opts.length) { activeIndex = -1; input.removeAttribute('aria-activedescendant'); return; }
      activeIndex = ((index % opts.length) + opts.length) % opts.length;
      opts.forEach((btn, i) => {
        const active = i === activeIndex;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      const active = opts[activeIndex];
      input.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    };

    const choose = value => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      hide();
      input.focus({ preventScroll: true });
    };

    const position = () => {
      if (list.hidden || !input.getBoundingClientRect) return;
      const rect = input.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportHeight = viewport?.height || window.innerHeight || document.documentElement.clientHeight || 800;
      const viewportWidth = viewport?.width || window.innerWidth || document.documentElement.clientWidth || 400;
      const mobile = viewportWidth <= 620 || /iPhone|iPad|Android/i.test(navigator.userAgent || '');
      if (mobile) {
        list.classList.add('is-mobile-fixed');
        wrap.classList.remove('free-suggest-up');
        const margin = 12;
        const preferred = Math.min(300, Math.max(170, viewportHeight * .42));
        const below = Math.max(0, viewportHeight - rect.bottom - 10);
        const above = Math.max(0, rect.top - 10);
        const openBelow = below >= Math.min(190, preferred * .65) || below >= above;
        const available = Math.max(120, openBelow ? below : above);
        const height = Math.min(preferred, available);
        const top = openBelow ? Math.min(viewportHeight - height - 8, rect.bottom + 6) : Math.max(8, rect.top - height - 6);
        list.style.left = `${margin}px`;
        list.style.width = `${Math.max(220, viewportWidth - margin * 2)}px`;
        list.style.top = `${Math.max(8, top)}px`;
        list.style.maxHeight = `${height}px`;
      } else {
        list.classList.remove('is-mobile-fixed');
        list.style.left = '';
        list.style.width = '';
        list.style.top = '';
        list.style.maxHeight = '';
        const below = viewportHeight - rect.bottom;
        const above = rect.top;
        wrap.classList.toggle('free-suggest-up', below < 210 && above > below);
      }
    };

    const render = () => {
      const all = FreeSuggest.valuesFor(input);
      matches = FreeSuggest.ranked(all, input.value);
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
      const query = Utils.tidyLocation(input.value);
      const exact = query && matches.some(value => Utils.locationKey(value) === Utils.locationKey(query));
      const label = sourceLabel();
      const heading = query ? `Matching ${label}` : `Existing ${label}`;
      const rows = matches.map((value, index) => {
        const meta = FreeSuggest.metaFor(input, value);
        return `
        <button type="button" class="free-suggest-option${meta.isShip ? ' is-ship-location' : ''}" id="${listId}-option-${index}" role="option" aria-selected="false" data-value="${Utils.esc(value)}">
          <span class="free-suggest-option-main">${meta.isShip ? '<span class="free-suggest-ship-anchor" aria-hidden="true">⚓</span>' : ''}<span>${Utils.esc(value)}</span></span><small>${meta.isShip ? 'Ship · ' : ''}Use existing</small>
        </button>`;
      }).join('');
      const empty = `<div class="free-suggest-empty">No existing ${label} match.</div>`;
      const freeText = query && !exact
        ? `<div class="free-suggest-note">Keep <b>${Utils.esc(query)}</b> to create a new ${label === 'regions' ? 'region' : label === 'home ports' ? 'home port' : 'location'}.</div>`
        : `<div class="free-suggest-note">Free typing is allowed.</div>`;
      list.innerHTML = `<div class="free-suggest-heading"><span>${heading}</span><span>${matches.length}</span></div>${rows || empty}${freeText}`;
      list.querySelectorAll('.free-suggest-option').forEach(btn => {
        const selectOption = event => {
          // Prevent iOS from blurring the field before the selection is applied.
          event.preventDefault();
          choose(btn.dataset.value || btn.textContent.trim());
        };
        btn.addEventListener('pointerdown', selectOption);
        btn.addEventListener('click', selectOption); // fallback for older WebKit
      });
    };

    const show = () => {
      clearTimeout(closeTimer);
      render();
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(position);
      setTimeout(position, 240); // iOS keyboard/visual viewport settles after focus
    };

    const hide = () => {
      clearTimeout(closeTimer);
      list.hidden = true;
      wrap.classList.remove('free-suggest-up');
      list.classList.remove('is-mobile-fixed');
      list.style.left = '';
      list.style.width = '';
      list.style.top = '';
      list.style.maxHeight = '';
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      activeIndex = -1;
    };

    input.addEventListener('focus', show);
    input.addEventListener('click', show);
    input.addEventListener('input', show);
    input.addEventListener('blur', () => { closeTimer = setTimeout(hide, 130); });
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') {
        if (list.hidden) show();
        event.preventDefault();
        event.stopPropagation();
        setActive(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        if (list.hidden) show();
        event.preventDefault();
        event.stopPropagation();
        setActive(activeIndex < 0 ? matches.length - 1 : activeIndex - 1);
      } else if (event.key === 'Enter' && !list.hidden && activeIndex >= 0) {
        event.preventDefault();
        event.stopPropagation();
        const selected = buttons()[activeIndex];
        if (selected) choose(selected.dataset.value || selected.textContent.trim());
      } else if (event.key === 'Escape' && !list.hidden) {
        event.preventDefault();
        event.stopPropagation();
        hide();
      } else if (event.key === 'Tab') {
        hide();
      }
    });

    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    window.addEventListener('resize', position);

    wrap.addEventListener('pointerdown', event => {
      if (event.target === input) return;
      if (event.target.closest?.('.free-suggest-list')) event.stopPropagation();
    });
  }
};
