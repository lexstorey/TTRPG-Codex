/*
  tools/v4145-check.js — v41.45 Fleet.
  Drives the real app in headless Chromium. Version-pinned; not part of the
  standing gate.

  Run:  python3 -m http.server 8899   (from the app root)
        node tools/v4145-check.js
*/
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8899/index.html';
let failed = 0, total = 0;
function check(name, ok, detail = '') {
  total++; if (!ok) failed++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const ignorable = t => /cdn\.jsdelivr\.net|supabase|status of 403/i.test(t || '');
  page.on('pageerror', e => { if (!ignorable(e.message)) errors.push(`pageerror: ${e.message}`); });
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text(), u = (m.location() || {}).url || '';
    if (!ignorable(t) && !ignorable(u)) errors.push(`console: ${t}`);
  });
  page.on('dialog', d => d.accept('7'));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof state !== 'undefined' && !!state.maps, null, { timeout: 20000 });

  check('boots with no JS errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('39-fleet.js loaded', await page.evaluate(() =>
    typeof Fleet === 'object' && typeof Render.fleet === 'function' && typeof Forms.fleetSquadron === 'function'));
  check('fleetSheet seeded on fresh boot', await page.evaluate(() => {
    const fs = state.fleetSheet;
    return !!fs && Array.isArray(fs.squadrons) && Array.isArray(fs.characters) && !!fs.flagship;
  }));

  // --- derived numbers, straight from the rules -----------------------------
  check('HP pool = ships x type HP', await page.evaluate(() =>
    Fleet.maxHp({ shipType: 'moderate', shipCount: 4 }) === 60 &&
    Fleet.maxHp({ shipType: 'light', shipCount: 6 }) === 60 &&
    Fleet.maxHp({ shipType: 'heavy', shipCount: 2 }) === 40));

  check('ships afloat derived from the pool', await page.evaluate(() => {
    const sq = { shipType: 'moderate', shipCount: 4, hp: 60 };
    const at = hp => Fleet.shipsAfloat({ ...sq, hp });
    return at(60) === 4 && at(46) === 4 && at(45) === 3 && at(31) === 3 && at(30) === 2 && at(1) === 1 && at(0) === 0;
  }));

  check('damage dice step down as ships are lost', await page.evaluate(() => {
    const sq = { shipType: 'moderate', shipCount: 6, armament: 'heavy' };
    const dmg = hp => Fleet.damageText({ ...sq, hp });
    return dmg(90) === '3d8 + 1' && dmg(60) === '2d8 + 1' && dmg(30) === '1d8 + 1' && dmg(0) === 'Destroyed';
  }));

  check('armament sets the die size', await page.evaluate(() =>
    Fleet.damageText({ shipType: 'light', shipCount: 2, armament: 'light', hp: 20 }) === '1d4 + 1' &&
    Fleet.damageText({ shipType: 'light', shipCount: 2, armament: 'medium', hp: 20 }) === '1d6 + 1'));

  check('movement defaults from ship type, override wins', await page.evaluate(() =>
    Fleet.movement({ shipType: 'moderate' }) === '3 squares' &&
    Fleet.movement({ shipType: 'light' }) === '2 squares' &&
    Fleet.movement({ shipType: 'light', movement: '4 squares' }) === '4 squares'));

  // --- the screen -----------------------------------------------------------
  await page.evaluate(() => App.go('fleet'));
  await page.waitForTimeout(500);
  check('Fleet screen renders', await page.evaluate(() =>
    !!document.querySelector('#screen-fleet .fl-head h2')));  // v46.22: 125's screen
  check('owned vessels moved onto the Fleet screen', await page.evaluate(() =>
    !!document.querySelector('#screen-fleet .fl-vessels')));

  // --- add a squadron and fight it ------------------------------------------
  await page.evaluate(async () => {
    state.fleetSheet.squadrons.push({
      id: 'sqd_test', name: 'Red Watch', shipType: 'moderate', shipCount: 4,
      armament: 'medium', commodoreLink: '', commodoreName: 'Kerrin',
      movement: '', dv: '14', av: '+6', notes: '', specialShipIds: [], hp: 60
    });
    Render.fleet();
  });
  check('squadron card renders', await page.locator('.fl-squad').count() === 1);
  // v41.48: the afloat note moved onto the HP line and was shortened to fit
  // ("4 of 4 afloat"). Still spelled out in words, which is the point.
  // v46.22: the row states its dice; ships afloat are on Battle › Fleet and the squadron sheet.
  check('row states its damage dice',
    (await page.locator('.fl-squad').innerText()).includes('2d6 + 2'));

  await page.evaluate(() => Fleet.damage('sqd_test', 20));
  await page.waitForTimeout(250);
  check('damage sinks a ship and drops the dice', await page.evaluate(() => {
    const sq = state.fleetSheet.squadrons[0];
    return Fleet.hp(sq) === 40 && Fleet.shipsAfloat(sq) === 3 && Fleet.damageText(sq) === '2d6 + 1';
  }));

  await page.evaluate(() => Fleet.damage('sqd_test', 100));
  await page.waitForTimeout(250);
  check('over-damage floors at zero, not negative', await page.evaluate(() => {
    const sq = state.fleetSheet.squadrons[0];
    return Fleet.hp(sq) === 0 && Fleet.destroyed(sq) && Fleet.damageText(sq) === 'Destroyed';
  }));
  check('destroyed squadron says so in text',
    (await page.locator('.fl-squad').innerText()).includes('Destroyed'));

  await page.evaluate(() => Fleet.damage('sqd_test', -1000));
  await page.waitForTimeout(250);
  check('healing caps at max HP', await page.evaluate(() =>
    Fleet.hp(state.fleetSheet.squadrons[0]) === 60));

  // --- reconfiguring mid-battle keeps damage taken --------------------------
  check('resizing a squadron preserves damage already taken', await page.evaluate(async () => {
    const sq = state.fleetSheet.squadrons[0];
    sq.hp = 40; // 20 damage taken of 60
    Forms.fleetSquadron('sqd_test');
    document.getElementById('sqCount').value = '6';
    await Actions.saveFleetSquadron('sqd_test');
    // 6 x 15 = 90 max, still 20 damage taken
    return Fleet.maxHp(sq) === 90 && Fleet.hp(sq) === 70;
  }));

  // --- doctrine --------------------------------------------------------------
  check('doctrine saves and shows its rule text', await page.evaluate(async () => {
    Forms.fleetDoctrine();
    const radio = document.querySelector('input[name="fleetDoctrine"][value="gunners"]');
    radio.checked = true;
    await Actions.saveFleetDoctrine();
    const txt = document.querySelector('#screen-fleet .fl-top').textContent;
    return state.fleetSheet.doctrine === 'gunners' && /one damage die one step|damage dice one step/i.test(txt);
  }));

  // v41.53: the two doctrines the DM revised. Asserted verbatim because these
  // are game rules -- a silent drift here misleads a table mid-battle.
  check('Long Gun and Running Repairs carry the current rules', await page.evaluate(() => {
    Forms.fleetDoctrine();
    const text = id => {
      const input = document.querySelector(`input[name="fleetDoctrine"][value="${id}"]`);
      return input ? input.closest('.fleet-doctrine-option').querySelector('.fleet-doctrine-text').textContent.trim() : '';
    };
    const lg = text('longgun'), rr = text('repairs');
    Modal.close();
    return lg === 'Increase the maximum range to 1200 ft (4 squares).'
      && rr === 'At the end of each round, one damaged squadron regains 5 HP (cannot exceed maximum).';
  }));
  check('explanatory prose stays on one line, not one word per row', await page.evaluate(() => {
    Forms.fleetDamage('squadron', 'sqd_test', 'Red Watch');
    const sub = document.querySelector('#modal .form-grid > .row-sub');
    const ok = !!sub && getComputedStyle(sub).display === 'block';
    Modal.close();
    return ok;
  }));

  // --- v41.47 LAYOUT, not just behaviour ------------------------------------
  // The original doctrine test set radio.checked in code and never looked at
  // the rendered control, so it passed while the list was visually destroyed:
  // every radio inherited `input {width:100%;min-height:46px}` and squeezed
  // its label to nothing. These assert the thing a human would have seen.
  check('doctrine radios render as radios, not full-width blocks', await page.evaluate(() => {
    Forms.fleetDoctrine();
    const r = document.querySelector('.fleet-doctrine-option input[type="radio"]');
    const w = r ? r.getBoundingClientRect().width : 999;
    const ok = !!r && w > 0 && w < 40;
    Modal.close();
    return ok;
  }));
  check('doctrine names and rule text are actually visible', await page.evaluate(() => {
    Forms.fleetDoctrine();
    const names = [...document.querySelectorAll('.fleet-doctrine-option .fleet-doctrine-name')];
    const texts = [...document.querySelectorAll('.fleet-doctrine-option .fleet-doctrine-text')];
    const visible = el => {
      const r = el.getBoundingClientRect();
      return r.width > 60 && r.height > 6 && el.textContent.trim().length > 3;
    };
    const ok = names.length === 10 && names.every(visible) && texts.every(visible);
    Modal.close();
    return ok;
  }));
  check('notable-ships checkboxes render as checkboxes', await page.evaluate(() => {
    Forms.fleetSquadronShips('sqd_test');
    const c = document.querySelector('.fleet-ship-option input[type="checkbox"]');
    const ok = !c || (c.getBoundingClientRect().width > 0 && c.getBoundingClientRect().width < 40);
    Modal.close();
    return ok;
  }));
  check('damage entry is an in-app modal, not a native prompt', await page.evaluate(() => {
    Fleet.promptDamage('sqd_test');
    const ok = !!document.getElementById('fleetDmgAmount');
    Modal.close();
    return ok;
  }));
  check('damage modal applies damage and repair from one positive number', await page.evaluate(async () => {
    const sq = state.fleetSheet.squadrons[0];
    sq.hp = Fleet.maxHp(sq);
    const full = Fleet.hp(sq);
    Fleet.promptDamage('sqd_test');
    document.getElementById('fleetDmgAmount').value = '10';
    Actions.applyFleetDamage('squadron', 'sqd_test', 1);
    await new Promise(r => setTimeout(r, 120));
    const hurt = Fleet.hp(sq);
    Fleet.promptDamage('sqd_test');
    document.getElementById('fleetDmgAmount').value = '10';
    Actions.applyFleetDamage('squadron', 'sqd_test', -1);
    await new Promise(r => setTimeout(r, 120));
    return hurt === full - 10 && Fleet.hp(sq) === full;
  }));
  // v46.22: hits are worked out from size and guns (v41.67), so the flagship editor has no hits field.
  check('flagship editor works hits out, no hand-typed hits', await page.evaluate(() => {
    FleetScreen.open('flagship');
    const ed = document.getElementById('flEditor');
    const ok = !!ed && !/hits \(/i.test(ed.textContent) && !!ed.querySelector('.fl-worked');
    Modal.close();
    return ok;
  }));

  check('doctrine rule text reads as prose, not shouted caps', await page.evaluate(() => {
    Forms.fleetDoctrine();
    const el = document.querySelector('.fleet-doctrine-option .fleet-doctrine-text');
    const cs = el ? getComputedStyle(el) : null;
    // The row is a <label>, and the global label style is uppercase + bold.
    const ok = !!cs && cs.textTransform === 'none' && parseInt(cs.fontWeight) < 700;
    Modal.close();
    return ok;
  }));
  // v46.22: damage is taken from Battle › Fleet's squadron sheet.
  check('a squadron sheet offers Take a hit', await page.evaluate(() => {
    Battle.squadron('sqd_test');
    const ok = [...document.querySelectorAll('#modal button')].some(b => b.textContent.trim() === 'Take a hit');
    Modal.close();
    return ok;
  }));

  // --- flagship --------------------------------------------------------------
  // v46.22: the flagship is edited in 125's editor (hits are worked out, not typed).
  check('flagship saves and tracks damage', await page.evaluate(async () => {
    FleetScreen.open('flagship');
    FleetScreen.set('name', 'Dowager Queen', true);
    FleetScreen.set('av', '+8', true);
    await FleetScreen.save();
    const max = Fleet.maxHp(state.fleetSheet.flagship);
    await Fleet.damageFlagship(10);
    return state.fleetSheet.flagship.name === 'Dowager Queen' && state.fleetSheet.flagship.av === '+8' && state.fleetSheet.flagship.hp === max - 10;
  }));
  await page.waitForTimeout(200);
  check('destroyed flagship warns about losing doctrine', await page.evaluate(async () => {
    await Fleet.damageFlagship(1000);
    Render.fleet();
    return /loses its doctrine|lost its doctrine/i.test(document.querySelector('#screen-fleet').innerText);
  }));

  // --- people link to the Codex ---------------------------------------------
  check('admiral can link to a Codex NPC', await page.evaluate(async () => {
    const npc = state.npcs[0];
    await Fleet.damageFlagship(-1000);
    FleetScreen.open('flagship');
    FleetScreen.set('link', `npc:${npc.id}`);
    await FleetScreen.save();
    Render.fleet();
    return state.fleetSheet.flagship.admiralNpcId === `npc:${npc.id}` && document.querySelector('#screen-fleet .fl-top').textContent.includes(npc.name);
  }));
  check('crew roster is offered alongside NPCs', await page.evaluate(() => {
    Forms.fleetCharacter('');
    const groups = [...document.querySelectorAll('#fcLink optgroup')].map(g => g.label);
    Modal.close();
    return groups.includes('Codex NPCs') && groups.includes('Crew');
  }));

  // --- Fleet is gone from Holdings ------------------------------------------
  await page.evaluate(() => App.go('holdings'));
  await page.waitForTimeout(500);
  const holdingsText = await page.locator('#screen-holdings').innerText();
  check('Holdings no longer shows a Fleet tab', !/^\s*Fleet\s*$/m.test(holdingsText)
    && !(await page.locator('#screen-holdings .fchip', { hasText: /^Fleet/ }).count()));
  check('Holdings still renders Bastions', /bastion/i.test(holdingsText));

  check('no JS errors during the whole run', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(`\n${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('harness crashed:', e); process.exit(1); });
