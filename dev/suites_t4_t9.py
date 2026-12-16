# Verification suites for T4 leftovers, T5.3 in-flight bar, T6 UI screens,
# T7 preview player, T8 campaign/progression/fortress/sandbox.
# Imported by verify.py (run via: python3 dev/verify.py).
import asyncio, json
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8317/index.html"
SHOT = "dev/shots/ilv"
SHOT = __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "shots", "ilv")


async def _new(p, query, shot=None):
    b = await p.chromium.launch()
    page = await b.new_page(viewport={"width": 1280, "height": 590})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await page.goto(BASE + query, wait_until="networkidle")
    await page.wait_for_timeout(900)
    return b, page, errs


async def t_t4_fx(p):
    """T4 leftovers: RAINMAKER airburst + molten rain, FRAGMENTATION cells,
    per-round spark-burst scale (SABOT_HEAT starburst vs BONDED_MUSHROOM compact)."""
    ok_all, out = True, {}

    b, page, errs = await _new(p, "?scene=range&round=RAINMAKER&power=300")
    rain = await page.evaluate("""()=>{ __game.fire();
      let zonesAtBurst=0, guard=0;
      while(!__game._dbg.airburst && guard++<240*2) __game.update(1/240);
      zonesAtBurst=__game.rain.length;
      for(let k=0;k<240*2;k++) __game.update(1/240);
      let molten=0; for(const pt of __game.particles) if(pt.type==='molten') molten++;
      return {air:__game._dbg.airburst||0, zonesAtBurst, spawned:__game._dbg.rain||0, molten,
              sparks:__game._dbg.sparksSpawned||0,
              phase:__game.projectile&&__game.projectile.phase}; }""")
    ok_r = rain["air"] and rain["zonesAtBurst"] >= 1 and rain["spawned"] >= 30 and not errs
    out["RAINMAKER"] = rain; ok_all &= ok_r
    await b.close()

    b, page, errs = await _new(p, "?scene=range&round=FRAGMENTATION&power=300")
    frag = await page.evaluate("""()=>{ __game.fire();
      for(let k=0;k<240*2;k++) __game.update(1/240);
      let deb=0; const w=__game.world;
      for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===5) deb++;
      return {fragments:__game._dbg.fragments||0, debris:deb,
              arch:__game.round.archetype, phase:__game.projectile&&__game.projectile.phase}; }""")
    ok_f = frag["fragments"] >= 5 and frag["debris"] >= 5 and frag["arch"] == "frag" and not errs
    out["FRAGMENTATION"] = frag; ok_all &= ok_f
    await b.close()

    # spark scale: same aim/power on the flat plate — SABOT_HEAT starburst must
    # spawn far more sparks than BONDED_MUSHROOM's compact bloom.
    sparks = {}
    for key in ("BONDED_MUSHROOM", "SABOT_HEAT"):
        b, page, errs = await _new(p, f"?scene=range&round={key}&power=300")
        st = await page.evaluate("""()=>{ __game.fire();
          for(let k=0;k<240*2;k++) __game.update(1/240);
          return {scale:__game.fx.sparkScale, starburst:!!__game.fx.starburst,
                  sparks:__game._dbg.sparksSpawned||0, burst:__game._dbg.starburst||0}; }""")
        sparks[key] = st
        await b.close()
    ok_s = (sparks["SABOT_HEAT"]["scale"] >= 2.5 and sparks["SABOT_HEAT"]["starburst"]
            and sparks["BONDED_MUSHROOM"]["scale"] <= 0.5
            and sparks["SABOT_HEAT"]["sparks"] > sparks["BONDED_MUSHROOM"]["sparks"] * 3)
    out["SPARK_SCALE"] = sparks; ok_all &= ok_s

    print(("PASS" if ok_all else "FAIL"), "T4-FX", json.dumps(out))
    return ok_all


async def t_t53_inflight(p):
    """T5.3: in-flight bar (Pause / Finish yellow / Skip + red tick), aftermath
    hold, shot log + View & playback deterministic seeded replay."""
    ok_all, out = True, {}
    b, page, errs = await _new(p, "?scene=range&round=AP_SOLID_SHOT")
    await page.click("#fire-btn")
    await page.wait_for_timeout(220)
    bar = await page.evaluate("""()=>({
      inflight: !document.getElementById('inflight-bar').classList.contains('hidden'),
      aim: !document.getElementById('bottom-bar').classList.contains('hidden'),
      finish: document.getElementById('if-finish').textContent,
      prog: document.getElementById('if-progress-fill').style.width,
      pause: document.getElementById('if-pause').textContent,
      skip: document.getElementById('if-skip').textContent })""")
    await page.screenshot(path=f"{SHOT}_inflight.png")
    ok_bar = (bar["inflight"] and not bar["aim"] and "Finish" in bar["finish"]
              and bar["prog"].endswith("%") and int(bar["prog"].rstrip("%") or 0) > 0)
    out["BAR"] = bar; ok_all &= ok_bar

    # Pause from the in-flight bar freezes the sim; RESUME unfreezes
    await page.click("#if-pause")
    await page.wait_for_timeout(120)
    paused = await page.evaluate("()=>({frozen:__loop.timeScale===0, open:!document.getElementById('menu-overlay').classList.contains('hidden')})")
    await page.click("#menu-close")
    await page.wait_for_timeout(120)
    resumed = await page.evaluate("()=>__loop.timeScale")
    ok_pause = paused["frozen"] and paused["open"] and resumed == 1
    out["PAUSE"] = {"paused": paused, "resumed": resumed}; ok_all &= ok_pause

    # Finish (yellow) ends the shot + aftermath now -> aim bar returns
    await page.click("#if-finish")
    await page.wait_for_timeout(180)
    fin = await page.evaluate("""()=>({resolved:__game.shotResolved(),
      aim:!document.getElementById('bottom-bar').classList.contains('hidden'),
      inflight:!document.getElementById('inflight-bar').classList.contains('hidden'),
      log:__game.shotLog.length})""")
    ok_fin = fin["resolved"] and fin["aim"] and not fin["inflight"] and fin["log"] == 1
    out["FINISH"] = fin; ok_all &= ok_fin

    # Second shot: natural terminal -> 1.4 s aftermath hold (in-flight bar stays,
    # banner SMASHING), then settle returns aim UI. Skip fast-forwards a third.
    hold = await page.evaluate("""()=>{ __game.resetScene(); __game.setAimAngle(-0.24); __game.setPower(300);
      __game.fire(); const p=__game.projectile; let guard=0;
      while(!p._finished && guard++<240*4) __game.update(1/240);
      const during={finished:p._finished, aftermath:+p.aftermath.toFixed(2), inflight:__game.inFlightActive(),
                    resolved:__game.shotResolved(), banner:__game.banner.text};
      for(let k=0;k<240*1.5;k++) __game.update(1/240);
      return {during, after:{resolved:__game.shotResolved(), inflight:__game.inFlightActive(),
              banner:__game.banner.text, log:__game.shotLog.length}}; }""")
    ok_hold = (hold["during"]["finished"] and hold["during"]["aftermath"] > 1.0
               and hold["during"]["resolved"] is False and "SMASH" in hold["during"]["banner"]
               and hold["after"]["resolved"] and not hold["after"]["inflight"] and "Unlimited" in hold["after"]["banner"])
    out["AFTERMATH"] = hold; ok_all &= ok_hold

    await page.click("#fire-btn")
    await page.wait_for_timeout(200)
    await page.click("#if-skip")
    await page.wait_for_timeout(180)
    skip = await page.evaluate("()=>({resolved:__game.shotResolved(), log:__game.shotLog.length, proj:!!__game.projectile})")
    ok_skip = skip["resolved"] and skip["log"] == 3
    out["SKIP"] = skip; ok_all &= ok_skip

    # Pause -> VIEW & PLAYBACK lists 3 shots; replay the full-sim shot (idx 1)
    # reproduces the logged phase + destroyed count from its stored seed.
    await page.click("#menu-btn"); await page.wait_for_timeout(120)
    await page.click("#menu-view"); await page.wait_for_timeout(250)
    rows = await page.locator(".playback-card .shot-row").count()
    await page.screenshot(path=f"{SHOT}_playback.png")
    logged = await page.evaluate("()=>__game.shotLog[1]")
    await page.click(".shot-replay[data-idx='1']")
    await page.wait_for_timeout(300)
    replay = await page.evaluate("""()=>{ const p=__game.projectile;
      for(let k=0;k<240*5;k++){ __game.update(1/240); if(__game.shotLog.length>=4) break; }
      return {replayed:__game._dbg.replayed||0, destroyed:__game.lastShot&&__game.lastShot.destroyed,
              phase:__game.lastShot&&__game.lastShot.phase, log:__game.shotLog.length}; }""")
    ok_replay = (rows == 3 and replay["replayed"] == 1
                 and replay["destroyed"] == logged["destroyed"] and replay["phase"] == logged["phase"])
    out["PLAYBACK"] = {"rows": rows, "logged": [logged["phase"], logged["destroyed"]], "replay": replay}
    ok_all &= ok_replay

    ok_all &= not errs
    if errs: out["errs"] = errs
    print(("PASS" if ok_all else "FAIL"), "T5.3", json.dumps(out))
    await b.close()
    return ok_all


async def t_t6_ui(p):
    """T6: no-param boot -> MAIN MENU; MORE / STORE / ARMORY grid / ROUND FILE /
    CAMPAIGN map / PRACTICE RANGE hub navigation and content."""
    ok_all, out = True, {}
    b, page, errs = await _new(p, "?")
    await page.wait_for_timeout(300)
    st = await page.evaluate("""()=>({screen:__ui.screen, mode:__ui.mode,
      menu:!!document.querySelector('.menu-screen'), hud:document.getElementById('hud').classList.contains('hidden'),
      play:!!document.querySelector('[data-to="campaign"]'), store:!!document.querySelector('[data-to="store"]'),
      hub:!!document.querySelector('[data-to="hub"]')})""")
    ok_menu = st["screen"] == "menu" and st["menu"] and st["hud"] and st["play"] and st["store"] and st["hub"]
    out["MENU"] = st; ok_all &= ok_menu
    await page.screenshot(path=f"{SHOT}_t6_menu.png")

    await page.click("button[data-to='more']"); await page.wait_for_timeout(200)
    more = await page.evaluate("()=>({screen:__ui.screen, txt:document.getElementById('screens').textContent.length})")
    out["MORE"] = more; ok_all &= more["screen"] == "more" and more["txt"] > 40
    await page.screenshot(path=f"{SHOT}_t6_more.png")

    await page.click("[data-act='nav'][data-to='menu']"); await page.wait_for_timeout(150)
    await page.click("button[data-to='store']"); await page.wait_for_timeout(200)
    store = await page.evaluate("()=>({screen:__ui.screen, txt:document.getElementById('screens').textContent.length})")
    out["STORE"] = store; ok_all &= store["screen"] == "store" and store["txt"] > 40
    await page.screenshot(path=f"{SHOT}_t6_store.png")

    await page.click("[data-act='nav'][data-to='menu']"); await page.wait_for_timeout(150)
    await page.click("button[data-to='armory']"); await page.wait_for_timeout(250)
    arm = await page.evaluate("""()=>({screen:__ui.screen, cards:document.querySelectorAll('.arm-card').length,
      page:document.querySelector('.arm-page, .arm-paging, #arm-page')?.textContent?.trim(),
      owned:document.querySelectorAll('.arm-card.owned, .arm-card .owned').length})""")
    ok_arm = arm["screen"] == "armory" and arm["cards"] == 8
    out["ARMORY"] = arm; ok_all &= ok_arm
    await page.screenshot(path=f"{SHOT}_t6_armory.png")

    # family filter dropdown
    await page.select_option("#arm-family", "HEAT"); await page.wait_for_timeout(200)
    heat_cards = await page.locator(".arm-card").count()
    out["ARMORY_HEAT"] = heat_cards
    ok_all &= heat_cards >= 6
    await page.select_option("#arm-family", "ALL"); await page.wait_for_timeout(200)

    await page.click(".arm-card"); await page.wait_for_timeout(500)
    rf = await page.evaluate("""()=>({screen:__ui.screen, right:!!document.querySelector('.rf-right'),
      name:document.querySelector('.rf-name')?.textContent, preview:!!(__ui.preview&&__ui.preview.active),
      stats:document.querySelectorAll('.stat-row').length, mats:document.querySelectorAll('.mat-row').length})""")
    ok_rf = (rf["screen"] == "roundfile" and rf["right"] and rf["preview"] and rf["stats"] == 4 and rf["mats"] == 6)
    out["ROUNDFILE"] = rf; ok_all &= ok_rf
    await page.screenshot(path=f"{SHOT}_t6_roundfile.png")

    await page.click("[data-act='nav'][data-to='armory']"); await page.wait_for_timeout(150)
    await page.click("[data-act='nav'][data-to='menu']"); await page.wait_for_timeout(150)
    await page.click("button[data-to='campaign']"); await page.wait_for_timeout(250)
    camp = await page.evaluate("""()=>({screen:__ui.screen, ch:__ui.chapter, stages:document.querySelectorAll('.stage-card').length,
      locked:document.querySelectorAll('.stage-card.locked').length, nav:document.querySelector('.camp-nav')?.textContent})""")
    ok_camp = (camp["screen"] == "campaign" and camp["ch"] == 1 and camp["stages"] == 5
               and camp["locked"] == 4 and "FIRST BREACHES" in camp["nav"] and "CH 1/28" in camp["nav"])
    out["CAMPAIGN"] = camp; ok_all &= ok_camp
    await page.screenshot(path=f"{SHOT}_t6_campaign.png")

    await page.click("[data-act='camp-next']"); await page.wait_for_timeout(200)
    ch2 = await page.evaluate("()=>({ch:__ui.chapter, nav:document.querySelector('.camp-nav')?.textContent, locked:document.querySelectorAll('.stage-card.locked').length})")
    out["CAMPAIGN_CH2"] = ch2
    ok_all &= ch2["ch"] == 2 and "WORKSHOP ROW" in ch2["nav"]

    await page.click("[data-act='nav'][data-to='menu']"); await page.wait_for_timeout(150)
    await page.click("button[data-to='hub']"); await page.wait_for_timeout(250)
    hub = await page.evaluate("""()=>({screen:__ui.screen, cards:document.querySelectorAll('.hub-card').length,
      txt:document.getElementById('screens').textContent})""")
    ok_hub = (hub["screen"] == "hub" and hub["cards"] == 3 and "TEST YOUR FORTRESS" in hub["txt"]
              and "MATERIAL RANGE" in hub["txt"] and "SANDBOX" in hub["txt"] and "ALL 60 ROUNDS" in hub["txt"])
    out["HUB"] = {"screen": hub["screen"], "cards": hub["cards"]}; ok_all &= ok_hub
    await page.screenshot(path=f"{SHOT}_t6_hub.png")

    ok_all &= not errs
    if errs: out["errs"] = errs
    print(("PASS" if ok_all else "FAIL"), "T6-UI", json.dumps(out))
    await b.close()
    return ok_all


async def t_t7_preview(p):
    """T7: impact-preview player — RT FLAT -> wipe -> RT ANGLED, SLOW = instant
    cut to pre-rolled SLOW FLAT (yellow button, no wipe), CUTAWAY toggle, card
    change resets SLOW, replay restarts."""
    ok_all, out = True, {}
    b, page, errs = await _new(p, "?")
    await page.click("button[data-to='armory']"); await page.wait_for_timeout(250)
    await page.click(".arm-card"); await page.wait_for_timeout(350)
    pv = await page.evaluate("""()=>({active:__ui.preview&&__ui.preview.active, tag:document.querySelector('#pv-corner')?.textContent,
      plate:document.getElementById('screens').textContent.includes('TEST PLATE: STEEL'),
      replay:!!document.querySelector("[data-act='pv-replay']"), slow:!!document.querySelector("[data-act='pv-slow']"),
      cut:!!document.querySelector("[data-act='pv-cut']"), passes:__ui.preview.passIdx})""")
    ok_a = pv["active"] and pv["tag"] == "FLAT" and pv["plate"] and pv["replay"] and pv["slow"] and pv["cut"]
    out["RT_FLAT"] = pv; ok_all &= ok_a

    # wait for automatic pass change to ANGLED 65
    angled = False
    for _ in range(28):
        await page.wait_for_timeout(150)
        st = await page.evaluate("()=>({pass:__ui.preview.passIdx, tag:document.querySelector('#pv-corner')?.textContent, wipe:__ui.preview.wipe.active})")
        if st["pass"] == 1 and st["tag"] == "ANGLED 65°":
            angled = True
            await page.wait_for_timeout(350)
            break
    ok_b = angled
    out["RT_ANGLED"] = {"angled": angled}
    ok_all &= ok_b
    await page.screenshot(path=f"{SHOT}_t7_angled.png")

    # SLOW = instant cut: slow true, pass 0, pre-rolled projectile already airborne, yellow button
    await page.click("[data-act='pv-slow']"); await page.wait_for_timeout(140)
    slow = await page.evaluate("""()=>{ const pv=__ui.preview, p=pv.game&&pv.game.projectile;
      return {slow:pv.slow, pass:pv.passIdx, tag:document.querySelector('#pv-corner')?.textContent,
        cls:document.querySelector("[data-act='pv-slow']").className, phase:p&&p.phase,
        x:pv.game?+pv.game.projStats().x.toFixed(1):null, wipe:pv.wipe.active}; }""")
    ok_c = (slow["slow"] and slow["pass"] == 0 and slow["tag"] == "FLAT" and "slow-on" in slow["cls"]
            and slow["phase"] in ("IN_FLIGHT", "PENETRATING", "RICOCHET", "SPENT") and slow["x"] > 40)
    out["SLOW"] = slow; ok_all &= ok_c
    await page.screenshot(path=f"{SHOT}_t7_slow.png")

    # CUTAWAY toggle
    await page.click("[data-act='pv-cut']"); await page.wait_for_timeout(100)
    cut = await page.evaluate("()=>({on:__ui.preview.cutawayView, cls:document.querySelector(\"[data-act='pv-cut']\").className})")
    out["CUTAWAY"] = cut; ok_all &= cut["on"] and "cut-on" in cut["cls"]

    # REPLAY restarts from the slow pre-roll
    await page.click("[data-act='pv-replay']"); await page.wait_for_timeout(120)
    rep = await page.evaluate("()=>({pass:__ui.preview.passIdx, slow:__ui.preview.slow, wipe:__ui.preview.wipe.active, t:__ui.preview.passT})")
    out["REPLAY"] = rep; ok_all &= rep["pass"] == 0 and rep["slow"] and rep["t"] < 0.6

    # card change via carousel resets SLOW and reloads preview
    await page.click("[data-act='car-next']"); await page.wait_for_timeout(350)
    chg = await page.evaluate("()=>({name:document.querySelector('.rf-name')?.textContent, slow:__ui.preview.slow, tag:document.querySelector('#pv-corner')?.textContent, round:__ui.preview.roundKey})")
    out["CARD_CHANGE"] = chg; ok_all &= (not chg["slow"]) and chg["tag"] == "FLAT" and chg["round"] != "AP_SOLID_SHOT"

    # back to armory destroys the preview
    await page.click("[data-act='nav'][data-to='armory']"); await page.wait_for_timeout(200)
    back = await page.evaluate("()=>({screen:__ui.screen, preview:!!__ui.preview})")
    out["BACK"] = back; ok_all &= back["screen"] == "armory" and not back["preview"]

    ok_all &= not errs
    if errs: out["errs"] = errs
    print(("PASS" if ok_all else "FAIL"), "T7-PREVIEW", json.dumps(out))
    await b.close()
    return ok_all


async def t_t8_progress(p):
    """T8: fresh profile (nothing pre-owned); stage 1 clear -> stars/coins/unlock;
    armory purchase + dependency lock; fortress upgrades; sandbox paint/speed;
    localStorage persistence; export/import round-trip."""
    ok_all, out = True, {}
    b, page, errs = await _new(p, "?")
    await page.evaluate("()=>localStorage.clear()")
    await page.reload(wait_until="networkidle"); await page.wait_for_timeout(500)
    fresh = await page.evaluate("()=>({coins:__progress.coins, owned:__progress.data.owned.slice(), stars:Object.keys(__progress.data.stars).length, fort:__progress.data.fortress})")
    ok_all &= fresh["coins"] == 0 and fresh["owned"] == ["AP_SOLID_SHOT"] and fresh["stars"] == 0
    out["FRESH"] = fresh

    # stage 1: aim at core -> clear -> rating modal
    await page.click("button[data-to='campaign']"); await page.wait_for_timeout(250)
    await page.click(".stage-card.next"); await page.wait_for_timeout(350)
    started = await page.evaluate("()=>({mode:__ui.currentMode, stage:__ui.stage&&__ui.stage.num, scene:__game.scene, shots:__game.shotLimit, round:__game.roundKey})")
    ok_all &= started["mode"] == "campaign" and started["stage"] == 1 and started["scene"] == "range" and started["shots"] == 4
    out["START"] = started
    run = await page.evaluate("""()=>{ __game.setAimAngle(-0.05); __game.setPower(300); __game.fire();
      let n=0; for(let k=0;k<240*8 && !__ui.modalKind;k++){ __game.update(1/240); n=k; }
      const r=__ui._ratingResult;
      return {coreHit:__game.coreHit, modal:__ui.modalKind, cleared:r&&r.cleared, stars:r&&r.stars,
        coins:r&&r.coins, total:__progress.coins, saved:__progress.data.stars,
        card:!!document.querySelector('.rating-card'), s2:__progress.stageUnlocked(2), s3:__progress.stageUnlocked(3),
        ch2:__progress.chapterUnlocked(2), steps:n}; }""")
    ok_r = (run["coreHit"] and run["modal"] == "rating" and run["cleared"] and run["stars"] == 3
            and run["coins"] == 94 and run["total"] == 94 and run["saved"].get("1") == 3
            and run["card"] and run["s2"] and not run["s3"] and not run["ch2"])
    out["STAGE1"] = run; ok_all &= ok_r
    await page.wait_for_timeout(300)
    await page.screenshot(path=f"{SHOT}_t8_rating.png")

    await page.click("[data-act='rating-next']"); await page.wait_for_timeout(350)
    nxt = await page.evaluate("()=>({stage:__ui.stage&&__ui.stage.num, mode:__ui.currentMode, scene:__game.scene, shots:__game.shotLimit, limit:__game.shotLimit})")
    out["NEXT"] = nxt; ok_all &= nxt["stage"] == 2 and nxt["mode"] == "campaign" and nxt["scene"] == "fortress" and nxt["shots"] == 4

    await page.evaluate("()=>__ui.showScreen('campaign')"); await page.wait_for_timeout(250)
    camp = await page.evaluate("()=>({locked:document.querySelectorAll('.stage-card.locked').length, ch:__ui.chapter})")
    out["MAP_AFTER"] = camp; ok_all &= camp["ch"] == 1 and camp["locked"] == 3

    # armory: buy APC_CAPPED with earned+added coins; dependency-locked FINNED_DART fails
    buy = await page.evaluate("""()=>{ __progress.addCoins(5000); __ui.showScreen('armory');
      const before=__progress.roundStatus('APC_CAPPED');
      const depOk=__progress.needsMet('FINNED_DART');
      const depBuy=__progress.buyRound('FINNED_DART');
      const ok=__progress.buyRound('APC_CAPPED');
      return {before, depBuy, depOk, depStatus:__progress.roundStatus('FINNED_DART'),
        ok, owned:__progress.ownsRound('APC_CAPPED'), status:__progress.roundStatus('APC_CAPPED'),
        coins:__progress.coins}; }""")
    ok_buy = (buy["before"] == "affordable" and not buy["depBuy"] and not buy["depOk"]
              and buy["depStatus"] == "needs" and buy["ok"] and buy["owned"]
              and buy["status"] == "owned" and buy["coins"] == 5094 - 250)
    out["BUY"] = buy; ok_all &= ok_buy

    # fortress upgrades (T8.3): buy one of each, then structure count grows 701 -> 857
    fort = await page.evaluate("""()=>{ __ui.showScreen('hub');
      const base=(()=>{ const g=__game; g.setScene('fortress',{fortress:null}); return g.structureCount(); })();
      __progress.addCoins(5000);
      const before=__progress.coins;
      const b1=__progress.buyFortUpgrade('roof'), b2=__progress.buyFortUpgrade('brace'), b3=__progress.buyFortUpgrade('core');
      const levels={...__progress.data.fortress};
      __ui.startGameplay('fortress',{mode:'fortress'});
      return {base, b1, b2, b3, levels, spent:before-__progress.coins, upgraded:__game.structureCount(),
        fortApplied:__game.fortressUpgrades}; }""")
    await page.wait_for_timeout(350)  # let syncHud tick once
    fort["resetHidden"] = await page.evaluate("()=>document.getElementById('reset-btn').classList.contains('hidden')")
    ok_fort = (fort["b1"] and fort["b2"] and fort["b3"] and fort["base"] == 701
               and fort["upgraded"] > fort["base"] + 100 and fort["spent"] == 950 and fort["resetHidden"])
    out["FORTRESS"] = fort; ok_all &= ok_fort
    await page.screenshot(path=f"{SHOT}_t8_fortress.png")

    # fortress upgrade modal from hub
    await page.evaluate("()=>__ui.showScreen('hub')"); await page.wait_for_timeout(200)
    await page.click("[data-act='fortress-change']"); await page.wait_for_timeout(200)
    fmodal = await page.locator(".fortress-card .fu-row").count()
    await page.screenshot(path=f"{SHOT}_t8_fortmodal.png")
    out["FORT_MODAL"] = fmodal; ok_all &= fmodal == 3
    await page.click("[data-act='close-modal']"); await page.wait_for_timeout(120)

    # sandbox: empty lot -> free placement via pointer drag + speed slider + bar visible
    await page.evaluate("()=>__ui.startGameplay('sandbox',{mode:'sandbox'})"); await page.wait_for_timeout(400)
    n0 = await page.evaluate("()=>__game.structureCount()")
    await page.mouse.move(430, 410); await page.mouse.down(); await page.mouse.move(560, 410, steps=3); await page.mouse.up()
    await page.click(".sb-mat[data-mat='7']")
    await page.mouse.move(600, 360); await page.mouse.down(); await page.mouse.move(700, 360, steps=3); await page.mouse.up()
    await page.evaluate("()=>{const s=document.getElementById('sb-time'); s.value='0.5'; s.dispatchEvent(new Event('input',{bubbles:true}));}")
    await page.wait_for_timeout(150)
    sand = await page.evaluate("""()=>({n:__game.structureCount(), bar:!document.getElementById('sandbox-bar').classList.contains('hidden'),
      build:__ui.sandbox.build, ts:__game.timeScale, loopTs:__loop.timeScale, lbl:document.getElementById('sb-time-val').textContent,
      mat:__ui.sandbox.mat})""")
    ok_sand = n0 == 9 and sand["n"] > n0 + 20 and sand["bar"] and sand["ts"] == 0.5 and sand["loopTs"] == 0.5 and sand["mat"] == 7
    out["SANDBOX"] = {"n0": n0, **sand}; ok_all &= ok_sand
    await page.screenshot(path=f"{SHOT}_t8_sandbox.png")

    # save persistence across reload + export/import round-trip
    await page.screenshot(path=f"{SHOT}_t8_pre.png")
    before = await page.evaluate("()=>({coins:__progress.coins, owned:__progress.data.owned.slice(), stars:{...__progress.data.stars}, fort:{...__progress.data.fortress}, exp:__progress.exportSave()})")
    await page.evaluate("()=>__ui.startGameplay('range',{mode:'range'})")
    await page.click("#menu-btn"); await page.wait_for_timeout(120)
    await page.click("#menu-settings"); await page.wait_for_timeout(200)
    ta = await page.locator("#save-area").input_value()
    await page.evaluate("()=>{ __progress.reset(); }")
    imp = await page.evaluate("(t)=>__progress.importSave(t)", ta)
    await page.goto(BASE + "?", wait_until="networkidle"); await page.wait_for_timeout(500)
    after = await page.evaluate("()=>({coins:__progress.coins, owned:__progress.data.owned.slice(), stars:{...__progress.data.stars}, fort:{...__progress.data.fortress}, keys:Object.keys(__progress.data)})")
    ok_save = (imp and after["coins"] == before["coins"] and after["owned"] == before["owned"]
               and after["stars"] == before["stars"] and after["fort"] == before["fort"]
               and len(ta) > 60 and "settings" in after["keys"])
    out["SAVE"] = {"imp": imp, "coins": after["coins"], "owned": after["owned"], "fort": after["fort"], "stars": after["stars"]}
    ok_all &= ok_save

    ok_all &= not errs
    if errs: out["errs"] = errs
    print(("PASS" if ok_all else "FAIL"), "T8-PROGRESS", json.dumps(out))
    await b.close()
    return ok_all


async def t_t95_catalog(p):
    """T9.5 catalog-fidelity pass: preview bg variants + SLOW zoom + card-open
    intro, material pip tones, carousel NEXT, locked TRY IN RANGE, armory tabs,
    menu XP strip/NEW BEST, store bundle sizes, cap-crush two-stage flash,
    ?shot=N deterministic capture."""
    ok_all, out = True, {}
    b, page, errs = await _new(p, "?")
    menu = await page.evaluate("()=>({xp:document.querySelector('.xp-strip')?.textContent||'', nb:document.querySelector('.menu-newbest')?.textContent||''})")
    ok_m = "XP" in menu["xp"] and menu["nb"] == "NEW BEST"; ok_all &= ok_m; out["MENU"] = menu
    await page.evaluate("()=>{__ui.showScreen('store'); __ui.storeTab='COLLECTIONS'; __ui.render();}"); await page.wait_for_timeout(150)
    store = await page.evaluate("()=>[...document.querySelectorAll('.store-card')].map(c=>c.textContent.replace(/\\s+/g,' '))")
    ok_s = (any("SOFT SHOT COLLECTION" in s and "4 ROUNDS" in s for s in store)
            and any("HESH COLLECTION" in s and "7 ROUNDS" in s for s in store)
            and any("SOLID CORE COLLECTION" in s and "8 ROUNDS" in s for s in store)
            and any("HEAT COLLECTION" in s and "4 ROUNDS" in s for s in store))
    ok_all &= ok_s; out["STORE"] = [s[:34] for s in store]
    await page.evaluate("()=>__ui.showScreen('armory')"); await page.wait_for_timeout(150)
    tabs = await page.evaluate("()=>[...document.querySelectorAll('.arm-tab')].map(t=>t.textContent)")
    ok_t = tabs == ["ROUNDS", "LAUNCHER", "FORTRESS", "STYLES"]; ok_all &= ok_t; out["TABS"] = tabs
    await page.evaluate("()=>{__ui.roundFileKey='SOFT_NOSE'; __ui.showScreen('roundfile');}")
    await page.wait_for_timeout(60)
    soft = await page.evaluate("()=>({intro:__ui.preview.intro, bg:__ui.preview.game.round.bg, bgKey:__ui.preview.renderer._bgKey, zoom:__ui.preview.renderer.cam.zoom, red:document.querySelectorAll('.mat-bar i.on.red').length, tryDis:document.querySelector('[data-act=\"try-round\"]').disabled})")
    ok_soft = soft["intro"] > 0 and soft["bg"] == "teal" and soft["bgKey"] == "teal" and soft["zoom"] == 1 and soft["red"] > 0 and soft["tryDis"] is False
    await page.wait_for_timeout(350)
    await page.click("[data-act='pv-slow']"); await page.wait_for_timeout(120)
    slow = await page.evaluate("()=>{const pv=__ui.preview; const cut={slow:pv.slow, zoom:pv.renderer.cam.zoom, wipe:pv.wipe.active}; pv._beginWipe(); const w={hold:pv.wipe.hold, fadeIn:pv.wipe.fadeIn}; pv.setSlow(false); return {...cut, ...w};}")
    ok_soft &= slow["slow"] and slow["zoom"] == 1.08 and slow["wipe"] is False and slow["hold"] == 0.55 and slow["fadeIn"] == 0.65
    out["SOFT"] = {"open": soft, "slow": slow}; ok_all &= ok_soft
    await page.evaluate("()=>{__ui.roundFileKey='HEAT_ROUND'; __ui.showScreen('roundfile');}"); await page.wait_for_timeout(300)
    heat = await page.evaluate("()=>({bg:__ui.preview.game.round.bg, bgKey:__ui.preview.renderer._bgKey, slow:__ui.preview.slow, zoom:__ui.preview.renderer.cam.zoom})")
    ok_h = heat["bg"] == "purple" and heat["bgKey"] == "purple" and heat["slow"] is False and heat["zoom"] == 1
    out["HEAT"] = heat; ok_all &= ok_h
    await page.evaluate("()=>{__ui.roundFileKey='FINNED_DART'; __ui.showScreen('roundfile');}"); await page.wait_for_timeout(250)
    fin = await page.evaluate("()=>({slots:[...document.querySelectorAll('.car-slot')].map(e=>e.textContent), tag:document.querySelector('.tag-lock')?.textContent||'', tryDis:document.querySelector('[data-act=\"try-round\"]').disabled})")
    ok_f = any("APDS SABOT · NEXT" in s for s in fin["slots"]) and "NEEDS APDS SABOT" in fin["tag"] and fin["tryDis"] is False
    await page.click("[data-act='try-round']"); await page.wait_for_timeout(350)
    tr = await page.evaluate("()=>({mode:__ui.currentMode, round:__game.roundKey, scene:__game.scene})")
    ok_f &= tr["mode"] == "range" and tr["round"] == "FINNED_DART" and tr["scene"] == "range"
    out["FINNED"] = {"open": fin, "try": tr}; ok_all &= ok_f
    ok_all &= not errs; out["errs"] = errs
    await b.close()
    b, page, errs = await _new(p, "?scene=range&round=APC_CAPPED&power=300")
    cap = await page.evaluate("()=>{__game.fire(); for(let k=0;k<480;k++) __game.update(1/240); return __game._dbg.capCrush||0;}")
    await b.close()
    b, page, errs2 = await _new(p, "?scene=range&round=AP_SOLID_SHOT&power=300")
    nocap = await page.evaluate("()=>{__game.fire(); for(let k=0;k<480;k++) __game.update(1/240); return __game._dbg.capCrush||0;}")
    await b.close()
    ok_c = cap == 2 and nocap == 0; out["CAP"] = {"APC_CAPPED": cap, "AP_SOLID_SHOT": nocap}; ok_all &= ok_c
    imgs = []
    for _ in range(2):
        b, page, errs3 = await _new(p, "?scene=range&shot=40&seed=7")
        imgs.append(await page.evaluate("()=>({ready:!!window.__shotReady, frames:window.__shotFrames, data:document.getElementById('game').toDataURL()})"))
        await b.close()
    ok_d = imgs[0]["ready"] and imgs[0]["frames"] == 40 and imgs[0]["data"] == imgs[1]["data"]
    out["SHOT"] = {"ready": imgs[0]["ready"], "frames": imgs[0]["frames"], "same": imgs[0]["data"] == imgs[1]["data"]}; ok_all &= ok_d
    print(("PASS" if ok_all else "FAIL"), "T9.5-CATALOG", json.dumps(out))
    return ok_all


async def t_t96_safari(p):
    """T9.6 iPhone Safari audit: visualViewport-sized #app + canvas (DPR cap),
    resize/toolbar shrink, rect-based toWorld, touchmove guard (canvas blocked,
    scroll lists allowed), visibility sleep/wake pause + resume + pagehide save,
    localStorage blocked (private mode) fallback, preview renderer dispose,
    no vh units / safe-area paddings present."""
    ok_all, out = True, {}
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = await ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await page.goto(BASE + "?scene=range&power=300", wait_until="networkidle")
    await page.wait_for_timeout(900)
    size = await page.evaluate("()=>{const c=document.getElementById('game'),r=document.getElementById('app').getBoundingClientRect();return {cw:c.width,ch:c.height,aw:Math.round(r.width),ah:Math.round(r.height),vh:getComputedStyle(document.documentElement).getPropertyValue('--vvh').trim()}}")
    ok_s = size["cw"] == 2532 and size["ch"] == 1170 and size["aw"] == 844 and size["ah"] == 390 and size["vh"] == "390px"
    await page.set_viewport_size({"width": 844, "height": 330}); await page.wait_for_timeout(250)
    shrunk = await page.evaluate("()=>{const c=document.getElementById('game'),r=document.getElementById('app').getBoundingClientRect();return {ch:c.height,ah:Math.round(r.height),vh:getComputedStyle(document.documentElement).getPropertyValue('--vvh').trim()}}")
    ok_s &= shrunk["ch"] == 990 and shrunk["ah"] == 330 and shrunk["vh"] == "330px"
    await page.set_viewport_size({"width": 844, "height": 390}); await page.wait_for_timeout(250)
    out["VIEWPORT"] = {"size": size, "shrunk": shrunk}; ok_all &= ok_s
    tw = await page.evaluate("()=>{const r=__ui.renderer,c=r.canvas.getBoundingClientRect();const w=r.toWorld(c.width/2,c.height/2);return {dx:Math.abs(w.x-r.cam.x),dy:Math.abs(w.y-r.cam.y)}}")
    ok_tw = tw["dx"] < 1e-6 and tw["dy"] < 1e-6; out["TOWORLD"] = tw; ok_all &= ok_tw
    tm_canvas = await page.evaluate("()=>{const e=new Event('touchmove',{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:[{}]});document.getElementById('game').dispatchEvent(e);return e.defaultPrevented;}")
    await page.evaluate("()=>{__ui.showScreen('armory'); __ui.openArmoryModal();}"); await page.wait_for_timeout(200)
    tm_scroll = await page.evaluate("()=>{const t=document.querySelector('.am-scroll');if(!t)return null;const e=new Event('touchmove',{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:[{}]});t.dispatchEvent(e);return e.defaultPrevented;}")
    ok_tm = tm_canvas is True and tm_scroll is False; out["TOUCHMOVE"] = {"canvasPrev": tm_canvas, "scrollPrev": tm_scroll}; ok_all &= ok_tm
    await page.evaluate("()=>{__ui.closeModal(); __ui.showScreen(null);}"); await page.wait_for_timeout(150)
    vis = await page.evaluate("""()=>{
      let saves=0; const orig=Storage.prototype.setItem; Storage.prototype.setItem=function(...a){saves++;return orig.apply(this,a);};
      const setHidden=(v)=>Object.defineProperty(document,'hidden',{value:v,configurable:true});
      setHidden(true); document.dispatchEvent(new Event('visibilitychange'));
      const hid={ts:__loop.timeScale,saves};
      setHidden(false); document.dispatchEvent(new Event('visibilitychange'));
      const woke={ts:__loop.timeScale};
      document.getElementById('menu-btn').click();
      setHidden(true); document.dispatchEvent(new Event('visibilitychange'));
      setHidden(false); document.dispatchEvent(new Event('visibilitychange'));
      const afterMenuWake={ts:__loop.timeScale,open:!document.getElementById('menu-overlay').classList.contains('hidden')};
      document.getElementById('menu-resume').click();
      const resumed={ts:__loop.timeScale};
      window.dispatchEvent(new Event('pagehide'));
      Storage.prototype.setItem=orig;
      return {hid,woke,afterMenuWake,resumed,saves};
    }""")
    ok_v = (vis["hid"]["ts"] == 0 and vis["hid"]["saves"] >= 1 and vis["woke"]["ts"] == 1
            and vis["afterMenuWake"]["ts"] == 0 and vis["afterMenuWake"]["open"] is True
            and vis["resumed"]["ts"] == 1 and vis["saves"] >= 3)
    out["WAKE"] = vis; ok_all &= ok_v
    priv = await page.evaluate("""async ()=>{
      const P=await import('./js/game/progress.js');
      const d=Object.getOwnPropertyDescriptor(window,'localStorage');
      Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('denied','SecurityError');}});
      let ok=false,err='';
      try{const pr=new P.Progress();pr.addCoins(10);pr.save();ok=pr.coins===10&&pr.ownsRound('AP_SOLID_SHOT');}catch(e){err=String(e);}
      Object.defineProperty(window,'localStorage',d);
      return {ok,err};
    }""")
    ok_p = priv["ok"] is True and priv["err"] == ""; out["PRIVATEMODE"] = priv; ok_all &= ok_p
    await page.evaluate("()=>{__ui.roundFileKey='SOFT_NOSE'; __ui.showScreen('roundfile');}"); await page.wait_for_timeout(250)
    pv1 = await page.evaluate("()=>({ro:!!__ui.preview.renderer._ro, cw:__ui.preview.canvas.width})")
    await page.evaluate("()=>__ui.showScreen('armory')"); await page.wait_for_timeout(150)
    pv2 = await page.evaluate("()=>({preview:__ui.preview})")
    ok_pv = pv1["ro"] is True and pv1["cw"] > 0 and pv2["preview"] is None
    out["PREVIEW"] = {"open": pv1, "after": pv2}; ok_all &= ok_pv
    css = await page.evaluate("""()=>{
      const txt=[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules].map(r=>r.cssText)}catch(e){return []}}).join('\\n');
      return {vh:/\\d(vh|dvh|svh|lvh)/.test(txt), safe:txt.includes('safe-area-inset'), modalPadding:/modal-ov[^}]*var\\(--sab\\)/.test(txt), coarse:matchMedia('(pointer: coarse)').matches};
    }""")
    ok_css = css["vh"] is False and css["safe"] is True and css["modalPadding"] is True
    out["CSS"] = css; ok_all &= ok_css
    ok_all &= not errs; out["errs"] = errs
    await page.screenshot(path=f"{SHOT}_safari_844.png")
    await b.close()
    print(("PASS" if ok_all else "FAIL"), "T9.6-SAFARI", json.dumps(out))
    return ok_all


async def t_t97_mobile(p):
    """T9.7 iPhone layouts + touch playthrough.
    Layout: menu / round file / campaign / hub / store (FEATURED + COLLECTIONS) /
    settings at 844×390 and 667×375 with touch emulation — no control off-screen,
    clipped by an overflow-hidden box, or overlapping the preview badges.
    Touch: real CDP touch drag for aim, power slider, FIRE tap, sandbox paint."""
    ok_all, out = True, {}
    LAYOUT = r"""() => {
      const W = innerWidth, H = innerHeight, issues = [];
      const root = document.getElementById('screens');
      const sel = 'button, select, input, textarea, .rf-name, .tag-yellow, .tag-green, .tag-lock, .stat-row, .mats-panel, .mat-row, .mat-bar i, .pv-viewport, .pv-title, .pv-plate, .pv-corner, .pv-buttons, .cutaway-panel, .arm-card, .stage-card, .hub-card, .store-card, .menu-main, .menu-side, .bottom-nav, .ui-topbar, .camp-side, .camp-head, .rf-actions, .rf-carousel, .modal-card, .settings-card, .set-row, .settings-actions, .save-area, .screen-body, .store-grid';
      for (const el of root.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const name = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) { issues.push(['OUT', name, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]); continue; }
        let a = el.parentElement;
        while (a && a !== document.body && a.id !== 'screens') {
          const acs = getComputedStyle(a); const ov = acs.overflow + acs.overflowX + acs.overflowY;
          if (/hidden|clip/.test(ov)) {
            const ar = a.getBoundingClientRect();
            if (r.left < ar.left - 1 || r.right > ar.right + 1 || r.top < ar.top - 1 || r.bottom > ar.bottom + 1) { issues.push(['CLIP', name, 'by', (a.className || a.id || a.tagName) + '']); break; }
          }
          a = a.parentElement;
        }
      }
      for (const el of root.querySelectorAll('.screen, .modal-card, .rf-right, .rf-left, .menu-body, .hub-cards, .camp-body, .screen-body, .store-grid, .arm-grid, .modal-ov')) {
        const cs = getComputedStyle(el); if (cs.display === 'none') continue;
        if (/hidden/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) issues.push(['VSCROLL-HIDDEN', el.className || el.id, el.scrollHeight, el.clientHeight]);
        if (/hidden/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2) issues.push(['HSCROLL-HIDDEN', el.className || el.id, el.scrollWidth, el.clientWidth]);
      }
      const tt = root.querySelector('.pv-title'), tp = root.querySelector('.pv-plate');
      if (tt && tp) { const a = tt.getBoundingClientRect(), b = tp.getBoundingClientRect(); if (a.right > b.left + 1 && a.top < b.bottom && b.top < a.bottom) issues.push(['OVERLAP', 'pv-title/pv-plate', Math.round(a.right), Math.round(b.left)]); }
      return issues.slice(0, 12);
    }"""
    sizes = ((844, 390), (667, 375))
    for (w, h) in sizes:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await page.goto(BASE + "?", wait_until="networkidle"); await page.wait_for_timeout(700)
        res = {}
        async def chk(name):
            res[name] = await page.evaluate(LAYOUT)
            await page.screenshot(path=f"{SHOT}_m{w}_{name}.png")
        await chk("menu")
        await page.evaluate("()=>{__ui.roundFileKey='AP_SOLID_SHOT'; __ui.showScreen('roundfile');}"); await page.wait_for_timeout(350); await chk("roundfile")
        await page.evaluate("()=>__ui.showScreen('campaign')"); await page.wait_for_timeout(250); await chk("campaign")
        await page.evaluate("()=>__ui.showScreen('hub')"); await page.wait_for_timeout(250); await chk("hub")
        await page.evaluate("()=>{__ui.showScreen('store'); __ui.storeTab='FEATURED'; __ui.render();}"); await page.wait_for_timeout(250); await chk("store")
        await page.evaluate("()=>{__ui.storeTab='COLLECTIONS'; __ui.render();}"); await page.wait_for_timeout(200); await chk("collections")
        await page.goto(BASE + "?scene=range&power=300", wait_until="networkidle"); await page.wait_for_timeout(700)
        await page.touchscreen.tap(400, 40)  # harmless tap to ensure touch pipeline is live
        await page.evaluate("()=>{document.getElementById('menu-btn').click();}"); await page.wait_for_timeout(150)
        await page.evaluate("()=>{document.getElementById('menu-settings').click();}"); await page.wait_for_timeout(250); await chk("settings")
        bad = {k: v for k, v in res.items() if v}
        ok_l = not bad and not errs
        out[f"{w}x{h}"] = {"screens": len(res), "bad": bad, "errs": errs}
        ok_all &= ok_l
        await b.close()

    # ---- touch playthrough (real CDP touch events) ----
    async def drag(cdp, p0, p1, steps=10):
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": p0[0], "y": p0[1], "id": 1}]})
        for i in range(1, steps + 1):
            t = i / steps
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": p0[0] + (p1[0] - p0[0]) * t, "y": p0[1] + (p1[1] - p0[1]) * t, "id": 1}]})
            await asyncio.sleep(0.02)
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    cdp = await ctx.new_cdp_session(page)
    await page.goto(BASE + "?scene=range&power=300", wait_until="networkidle"); await page.wait_for_timeout(900)
    a0 = await page.evaluate("()=>({ang:__game.aim.angle, valid:__game.aim.valid})")
    await drag(cdp, (450, 220), (500, 140))
    await page.wait_for_timeout(120)
    a1 = await page.evaluate("()=>({ang:__game.aim.angle, valid:__game.aim.valid})")
    ok_aim = abs(a1["ang"] - a0["ang"]) > 0.04 and a1["valid"] is True
    box = await page.locator("#power").bounding_box()
    p0 = await page.evaluate("()=>__game.power")
    await drag(cdp, (box["x"] + box["width"] * 0.35, box["y"] + box["height"] / 2), (box["x"] + box["width"] * 0.8, box["y"] + box["height"] / 2), steps=10)
    await page.wait_for_timeout(120)
    p1 = await page.evaluate("()=>__game.power")
    ok_pow = abs(p1 - p0) >= 10
    fb = await page.locator("#fire-btn").bounding_box()
    await page.touchscreen.tap(fb["x"] + fb["width"] / 2, fb["y"] + fb["height"] / 2)
    await page.wait_for_timeout(150)
    fired = await page.evaluate("()=>({shots:__game.shotsFired, proj:!!__game.projectile, phase:__game.projectile&&__game.projectile.phase, zoom:__game.renderer.cam.zoom, art:!!(__game.projectile&&typeof __game.projectile.artAngle==='number')})")
    ok_fire = fired["shots"] == 1 and fired["proj"] is True and fired["art"] is True
    await page.goto(BASE + "?scene=sandbox", wait_until="networkidle"); await page.wait_for_timeout(900)
    s0 = await page.evaluate("()=>__game.structureCount()")
    await drag(cdp, (420, 150), (540, 210), steps=14)
    await page.wait_for_timeout(120)
    s1 = await page.evaluate("()=>__game.structureCount()")
    ok_paint = s1 - s0 >= 10
    await page.screenshot(path=f"{SHOT}_touch_sandbox.png")
    out["TOUCH"] = {"aim": [round(a0["ang"], 3), round(a1["ang"], 3), ok_aim], "power": [p0, p1, ok_pow], "fire": fired, "paint": [s0, s1, ok_paint], "errs": errs}
    ok_all &= ok_aim and ok_pow and ok_fire and ok_paint and not errs
    await b.close()
    print(("PASS" if ok_all else "FAIL"), "T9.7-MOBILE", json.dumps(out))
    return ok_all


async def t_t98_impact(p):
    """T9.8 Impact/aftermath FX (reference video match) + other family shells.
    Impact: flash cone, fireball pulses, starburst, fireblobs, embers, soft smoke
    (lit then grey) and lingering hole flames; bright pixels near the hole.
    Shells: every family sample draws its own silhouette in flight."""
    ok_all, out = True, {}
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await page.goto(BASE + "?scene=range&angle=-0.05&power=300&shot=0", wait_until="networkidle"); await page.wait_for_timeout(800)
    burst = await page.evaluate("""()=>{ __loop.stop(); __game.resetScene(); __game.setAimAngle(-0.05); __game.setPower(300); __game.fire();
      let f=0; while(f++<80 && __game.projectile.phase!=='PENETRATING'){ for(let k=0;k<4;k++) __game.update(1/240); }
      const hit = __game.projectile.impactBurst === true;
      const hole = [__game.renderer.sx(__game.projStats().x), __game.renderer.sy(__game.projStats().y)];
      for(let i=0;i<22;i++){ for(let k=0;k<4;k++) __game.update(1/240); }
      const cts={}; for(const pt of __game.particles) if(!(pt.delay>0)) cts[pt.type]=(cts[pt.type]||0)+1;
      __game.renderer.render(__game.world,__game.particles,__game);
      const c=__game.renderer.canvas, g=c.getContext('2d'); const d=g.getImageData(hole[0]-300, Math.max(0,hole[1]-110), 420, 220).data;
      let white=0, warm=0, lit=0;
      for(let i=0;i<d.length;i+=4){ const r=d[i],gg=d[i+1],bb=d[i+2];
        if(r>225&&gg>205&&bb>150) white++; if(r>200&&gg>110&&r-bb>60) warm++; if(r>170&&gg<150&&bb<150&&r-bb>40) lit++; }
      return {hit, cts, zoom:+__game.renderer.cam.zoom.toFixed(2), white, warm}; }""")
    await page.wait_for_timeout(60)
    late = await page.evaluate("""()=>{ for(let i=0;i<78;i++){ for(let k=0;k<4;k++) __game.update(1/240); }
      const cts={}; let litSmoke=0, greySmoke=0; for(const pt of __game.particles) if(pt.type==='smoke'&&!(pt.delay>0)){ cts.smoke=(cts.smoke||0)+1; if(pt.lit) litSmoke++; else greySmoke++; }
      for(const pt of __game.particles) if(!(pt.delay>0) && (pt.type==='fireblob'||pt.type==='flame'||pt.type==='mote')) cts[pt.type]=(cts[pt.type]||0)+1;
      __game.renderer.render(__game.world,__game.particles,__game);
      const c=__game.renderer.canvas, g=c.getContext('2d'); const d=g.getImageData(0, 0, c.width, c.height).data;
      let grey=0; for(let i=0;i<d.length;i+=4){ const r=d[i],gg=d[i+1],bb=d[i+2]; const mx=Math.max(r,gg,bb), mn=Math.min(r,gg,bb); if(mx>55&&mx<135&&mx-mn<40) grey++; }
      return {cts, litSmoke, greySmoke, grey}; }""")
    ok_b = (burst["hit"] and burst["cts"].get("fireblob", 0) >= 4 and burst["cts"].get("mote", 0) >= 20
            and burst["cts"].get("smoke", 0) >= 10 and burst["cts"].get("spark", 0) >= 100
            and burst["zoom"] >= 1.7 and burst["white"] >= 800 and burst["warm"] >= 800
            and late["litSmoke"] >= 1 and late["greySmoke"] >= 3 and late["grey"] >= 4000
            and late["cts"].get("fireblob", 0) >= 1)
    out["AP_IMPACT"] = {"burst": burst, "late": late, "ok": ok_b}; ok_all &= ok_b; await b.close()

    fams = ["AP_SOLID_SHOT", "SOFT_NOSE", "HEAT_ROUND", "HESH_ROUND", "HE_BLAST", "APHE_HYBRID",
            "APDS_SABOT", "FINNED_DART", "WEDGE", "DRILLHEAD", "ANVIL", "QUAKE"]
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = await ctx.new_page(); errs2 = []
    page.on("pageerror", lambda e: errs2.append(str(e)))
    shells = {}
    for key in fams:
        await page.goto(BASE + f"?scene=range&round={key}&power=300", wait_until="networkidle"); await page.wait_for_timeout(500)
        st = await page.evaluate("""()=>{ __loop.stop(); let fired=false;
          for (const pw of [300, 280, 260, 240, 320, 220, 350, 400, 200]) { __game.setPower(pw); fired=__game.fire(); if (fired) break; }
          if (!fired) return {fired, phase:null, ink:0};
          for(let i=0;i<2;i++){ for(let k=0;k<4;k++) __game.update(1/240); }
          const p=__game.projectile; const phase=p&&p.phase; const s=__game.projStats(); const R=__game.renderer;
          R.render(__game.world,__game.particles,__game);
          const c=R.canvas, g=c.getContext('2d'); const cx=Math.round(R.sx(s.x)), cy=Math.round(R.sy(s.y));
          const x0=Math.max(0,Math.min(c.width-220,cx-110)), y0=Math.max(0,Math.min(c.height-130,cy-65));
          const d=g.getImageData(x0,y0,220,130).data; let ink=0;
          for(let i=0;i<d.length;i+=4){ if(Math.abs(d[i]-14)+Math.abs(d[i+1]-20)+Math.abs(d[i+2]-32) > 36) ink++; }
          return {fired, phase, ink, name:__game.round.name, fam:__game.round.family}; }""")
        shells[key] = [st["phase"], st["ink"]]
        if not (st["fired"] and st["phase"] == "IN_FLIGHT" and st["ink"] >= 120): ok_all = False; shells[key].append("BAD")
    out["SHELLS"] = shells
    ok_all &= not errs and not errs2
    if errs or errs2: out["errs"] = errs + errs2
    await b.close()
    print(("PASS" if ok_all else "FAIL"), "T9.8-IMPACT", json.dumps(out))
    return ok_all
