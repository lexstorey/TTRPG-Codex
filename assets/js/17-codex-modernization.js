/*
  17-codex-modernization.js — v40.12 Codex modernization sweep

  Retires the last relationship/navigation surfaces that still used pre-v40
  lists. All of them now route through the shared, secrecy-aware Connections
  renderer introduced in v40.10.
*/
(() => {
  const connectionItemFor = (type, id, reason='', options={}) => {
    const item = Utils.codexConnectionItemForRef?.(type, id, reason, options);
    return item && Components.codexConnectionItem ? Components.codexConnectionItem(item, { full:true }) : '';
  };

  const connectionGridSheet = (title, intro, items) => {
    const rows = items.filter(Boolean).join('');
    if (!rows) return App.toast('No visible Codex records were found.');
    App.openSheet(title, `<div class="codex-modern-picker">
      ${intro ? `<div class="rule-note compact-rule">${Utils.esc(intro)}</div>` : ''}
      <div class="codex-connection-explorer-grid">${rows}</div>
    </div>`);
  };

  // Surname links used to open an old lrow list. They now use the same icons,
  // chips, muted states and secrecy filtering as every other Codex connection.
  App.openFamilySurname = function(surname) {
    const visible = (Utils.familyBySurname?.(surname) || []).map(member =>
      connectionItemFor(member.type, member.id, 'Shares this surname', { name:member.name, kind:member.kind })
    ).filter(Boolean);
    if (visible.length < 2) return App.toast('No other visible matching surname is recorded.');
    connectionGridSheet(`${surname} family`, 'Visible Codex characters sharing this surname. Manual family links remain available for relatives with different names.', visible);
  };

  // Ambiguous blue note links now use full Codex tiles instead of a plain text
  // chooser, making type, status and inactive/dead state clear before opening.
  App.openCodexMention = function(encodedRefs, label) {
    let refs = [];
    try { refs = JSON.parse(decodeURIComponent(encodedRefs || '')); } catch (e) { refs = []; }
    refs = Utils.codexDistinctMentionRefs?.(refs, label) || refs;
    const items = refs.map(ref => connectionItemFor(ref.type, ref.id, `Matches “${String(label || '').trim()}”`)).filter(Boolean);
    if (!items.length) return App.toast('That linked entry is no longer available.');
    if (items.length === 1) {
      const ref = refs.find(row => Utils.codexConnectionItemForRef?.(row.type, row.id));
      return ref ? App.openCodexReference(ref.type, ref.id) : App.toast('That linked entry is no longer available.');
    }
    connectionGridSheet(`Choose “${String(label || '').trim()}”`, 'This name belongs to more than one visible Codex entry. Choose the record you intended.', items);
  };

  // Any older button or restored modal that still asks for Mentioned in is
  // redirected to the modern References explorer instead of resurrecting the
  // former oversized backlink list.
  App.openCodexBacklinks = function(type, id) {
    return App.openCodexConnections(type, id, 'group:reference');
  };

  // Ship Crew is already a direct connection category. Keep the convenient
  // Crew button, but route it to the shared explorer rather than the retired
  // standalone filtered NPC sheet.
  App.openShipCrew = function(id) {
    const ship = (state.ships || []).find(row => String(row.id) === String(id));
    if (!ship || !Utils.tidyLocation(ship.name)) return;
    if (typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(ship)) return App.toast('That secret ship is not shared with this profile.');
    const data = Utils.codexConnectionData?.({ type:'ship', id:ship.id });
    const crew = data?.categories?.find(category => category.key === 'crew');
    if (!crew?.items?.length) return App.toast('No visible crew records are linked to this ship.');
    return App.openCodexConnections('ship', ship.id, 'category:crew');
  };
})();
