"""
tools/signed_in.py — a browser context that is already let in, for checks that look at what a
person sees when they come back (the opening, the first screen).

Since v49.4 somebody who has to log in sees the login's own book instead of the opening, so a
check of the opening needs a device that is in: sign_in(ctx, BASE), straight after new_context
and before any add_init_script.
"""


def sign_in(ctx, base):
    pg = ctx.new_page()
    pg.goto(base, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.dmRosterEntry === 'function' && !!App.dmRosterEntry()", timeout=20000)
    pg.evaluate("""async () => {
      App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), App.nonDmRoster()[0].name, PLAYER_TTL_HOURS);
      localStorage.setItem('shacklesCampaignV1', Campaign.slug);
      localStorage.setItem('shackles-last-opened', JSON.stringify({ [Campaign.slug]: new Date().toISOString() }));
      for (const r of await navigator.serviceWorker?.getRegistrations?.() || []) await r.unregister();
    }""")
    pg.close()
