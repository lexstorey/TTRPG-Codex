/* Shared Codex browse rows. Category adapters supply content; this renderer owns markup.
   Native buttons follow https://github.com/w3c/aria-practices/tree/main/content/patterns/button.
   This is app-specific code, not a vendored third-party component. */
const CodexRows = (() => {
  const esc = value => Utils.esc(String(value ?? ''));
  const join = values => values.filter(Boolean).join(' · ');
  const badge = (text, tone = '') => ({ text, tone });
  const visible = record => record && (!Utils.canViewSecret || Utils.canViewSecret(record));

  function render(view) {
    const title = String(view.title || 'Unnamed entry');
    const subtitle = String(view.subtitle || '');
    const attributes = Object.entries(view.data || {}).map(([key, value]) => `data-${key}="${esc(value)}"`).join(' ');
    const badges = (view.badges || []).filter(item => item.text !== '' && item.text != null)
      .map(item => `<span class="chip ${esc(item.tone || '')}" title="${esc(item.description || item.text)}">${esc(item.text)}</span>`).join('');
    const image = view.imageHtml || (view.image ? `<span class="avatar codex-row-thumbnail"><img src="${esc(Utils.safeImageUrl(view.image))}" alt="" loading="lazy" decoding="async"></span>` : '');
    const portrait = image && view.imageAction
      ? `<button type="button" class="avatar-btn codex-row-portrait" aria-label="View portrait for ${esc(title)}" onclick="${esc(view.imageAction)}">${image}</button>` : '';
    const thumbnail = portrait ? '' : image;
    const pin = view.pinHtml || (view.pinType && view.record ? Components.pinToggle(view.pinType, view.record) : '');
    const label = join([view.secret ? 'Secret' : '', title, view.statusLabel]);
    return `<div class="lrow codex-entry-row ${esc(view.className || '')}${view.secret ? ' secret-record-row' : ''}${view.compact ? ' codex-entry-item' : ''}" ${attributes}>
      ${portrait}
      <button type="button" class="lrow-main lrow-open codex-row-open" ${attributes} aria-label="${esc(label)}" onclick="${esc(view.action)}">
        ${thumbnail}
        <span class="lrow-text"><span class="lrow-title" title="${esc(title)}">${view.secret ? '◆ ' : ''}${esc(title)}</span>${subtitle ? `<span class="lrow-sub" title="${esc(view.subtitleDescription || subtitle)}">${esc(subtitle)}</span>` : ''}</span>
        <span class="lrow-end">${view.detail ? `<span class="codex-row-detail ${esc(view.detailClass || '')}">${esc(view.detail)}</span>` : ''}${badges}<span class="lrow-chevron" aria-hidden="true">›</span></span>
      </button>
      ${pin}
    </div>`;
  }

  function entry(type, record, context = {}) {
    if (!record || !visible(record)) return '';
    if (record._inventoryKind === 'loot') type = 'loot';
    const view = {
      title: CodexEntries.name(type, record) || (type === 'quest' ? 'Untitled quest' : 'Unnamed entry'),
      subtitle: context.meta || '', image: CodexEntries.image(type, record), record,
      pinType: Actions._pinStores?.[type] ? type : '', secret: record.secret === true,
      action: 'App.openCodexReference(this.dataset.refType,this.dataset.refId)',
      data: { 'ref-type': type, 'ref-id': record.id }, className: 'codex-overview-row'
    };
    const adapter = adapters[type];
    if (adapter) Object.assign(view, adapter(record, context));
    return render(view);
  }

  const adapters = {
    quest(record) {
      return { className: 'quest-row', subtitle: join([record.giver, record.location]),
        detail: record.completedDay || record.createdDay ? `Day ${record.completedDay || record.createdDay}` : '', detailClass: 'lrow-day',
        badges: [badge(record.status || 'Unknown')], data: { 'ref-type': 'quest', 'ref-id': record.id, status: record.status || 'Unknown' } };
    },
    npc(record) {
      const dead = record.status === 'Dead';
      const overlay = App.effectiveUiOverlay?.();
      const overlaid = overlay === UI_EASTER_EGG_FLUMPH || overlay === UI_EASTER_EGG_DADDY;
      return { className: `npc-row${dead ? ' dead-row' : ''}`, subtitle: join([record.job, Utils.tidyLocation(record.location) || 'Unknown']),
        image: '', imageHtml: Components.npcAvatar('npcs', record),
        imageAction: !overlaid && ImageCache.resolve('npcs', record) ? `Forms.npcImage(${JSON.stringify(String(record.id))})` : '',
        badges: [badge(record.attitude || 'Unknown', Utils.attitudeChipClass(record.attitude, dead))], statusLabel: record.status || 'Unknown' };
    },
    ship(record) {
      const captain = Components.shipOfficerRef(record, 'captain');
      const crew = (state.npcs || []).filter(n => visible(n) && Utils.locationKey(n.location) === Utils.locationKey(record.name)).length;
      const relation = record.relation || 'Unknown';
      return { className: 'codex-ship-card', image: CodexEntries.image('ship', record, 'connection'),
        subtitle: join([captain.hidden ? 'Secret captain' : captain.name || (captain.id ? 'Unavailable captain' : 'Unassigned captain'), record.homePort || (crew ? `${crew} crew` : '')]),
        badges: [badge(relation, /owned|allied|friendly/i.test(relation) ? 'ok' : /hostile|enemy/i.test(relation) ? 'danger' : /suspicious/i.test(relation) ? 'warn' : '')],
        statusLabel: join([record.status || 'Unknown', relation]), data: { 'ref-type': 'ship', 'ref-id': record.id, status: String(record.status || 'Unknown').toLowerCase() } };
    },
    location(record) {
      const links = Utils.locationLinks(record.name);
      const uses = links.npcs.length + links.quests.length + links.holdings.length + links.ships.length;
      const counts = join([links.npcs.length ? `${links.npcs.length} NPC${links.npcs.length === 1 ? '' : 's'}` : '', links.quests.length ? `${links.quests.length} quest${links.quests.length === 1 ? '' : 's'}` : '']);
      return { className: 'place-row', subtitle: join([Utils.tidyLocation(record.region), record.kind]) || (uses ? `Used by ${uses} records` : ''), badges: counts ? [badge(counts)] : [] };
    },
    player(record) { return { subtitle: record.name ? `Played by ${record.name}` : '' }; },
    pc(record) { return { className: 'npc-row dead-row', subtitle: join([`Level ${record.level || '?'}`, record.charClass]), badges: [badge(record.outcome || 'Died', record.outcome === 'Died' ? 'danger' : '')] }; },
    org(record) {
      const leader = (state.npcs || []).find(n => String(n.id) === String(record.leaderNpcId) && visible(n));
      const row = { type: 'org', id: record.id, record };
      const count = Utils.codexConnectionCount(row);
      return { subtitle: join([record.location, leader ? `Led by ${leader.name}` : '']), badges: count ? [badge(count)] : [] };
    },
    handout(record) {
      return { className: 'handout-row', image: App.handoutSrc(record), subtitle: App.handoutQuests(record).map(q => q.title || q.name || 'Untitled quest').join(' · ') };
    },
    event(record) {
      const overdue = !record.completed && Number(record.day || 0) < Number(state.campaign?.currentDay || 1);
      return { className:'codex-event-row', subtitle: typeof Calendar !== 'undefined' ? Calendar.formatARShort(record.day) : `Day ${record.day || '?'}`,
        badges: [badge(record.completed ? 'Completed' : overdue ? 'Overdue' : Number(record.day) === Number(state.campaign?.currentDay || 1) ? 'Today' : 'Upcoming', record.completed ? '' : overdue ? 'danger' : 'ok')] };
    },
    map(record) {
      const count = (record.pins || []).filter(pin => !Utils.canViewMapPin || Utils.canViewMapPin(record, pin)).length;
      return { subtitle: join([record.chartType === 'world' ? 'World chart' : record.chartType === 'bastion' ? 'Bastion chart' : 'Place chart', `${count} marker${count === 1 ? '' : 's'}`]), badges: record.locked ? [badge('Locked')] : [] };
    },
    loot: record => item(record, 'loot'),
    playerItem: record => item(record, 'playerItem')
  };

  function item(record, type) {
    const rarity = More.rarityMeta(record.rarity);
    const quantity = Utils.n(record.qty) || 0;
    const tier = More.isConsumable(record) ? `${rarity.label} consumable` : rarity.label;
    return { compact: true, className: `loot-row ${rarity.cls}`, image: '',
      imageHtml: ItemPictures.thumbnail(record, type === 'loot' ? 'loot' : 'playerItems'),
      subtitle: join([type === 'loot' ? 'Unheld' : App.displayName(record.owner) || 'Unheld', record.type || 'Other', tier, quantity === 1 ? '' : `×${quantity}`, More.requiresAttunement(record) ? 'Attunement' : '']),
      detail: Utils.n(record.price) > 0 ? `${Utils.n(record.price).toLocaleString()}gp` : '—', detailClass: 'loot-row-price', pinType: '' };
  }

  function thread(record) {
    const count = record.quests.length;
    const details = join([`${count} active quest${count === 1 ? '' : 's'}`, record.npcs.length ? `${record.npcs.length} living NPCs` : '', record.ships.length ? `${record.ships.length} active ships` : '']);
    return render({ title: record.location || 'Unplaced quests', subtitle: record.quests.slice(0, 3).map(q => q.name).join(' · ') || details,
      subtitleDescription: details, className: 'codex-story-thread', imageHtml: `<span class="codex-thread-marker" aria-hidden="true">${record.location ? '◎' : '?'}</span>`,
      badges: [badge(count)], data: { 'thread-location': encodeURIComponent(record.location || '') }, action: 'App.openCodexStoryThread(this.dataset.threadLocation)' });
  }

  return { render, entry, thread };
})();
