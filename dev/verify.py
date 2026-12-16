# Consolidated Playwright verification suite for Impact Lab.
# Run:  cd /mnt/agents/output/impact-lab/game && python3 -m http.server 8317 &
#       python3 /mnt/agents/output/impact-lab/dev/verify.py
# Screenshots land in dev/shots (persistent) — inspect them per the look-don't-trust rule.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8317/index.html"
SHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots", "ilv")
os.makedirs(os.path.dirname(SHOT), exist_ok=True)

async def new_page(p, query=""):
    # no-param boot now lands on the MAIN MENU (T6.2); harness suites boot directly
    if not query: query = "?scene=range"
    b = await p.chromium.launch()
    page = await b.new_page(viewport={"width": 1280, "height": 590})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    await page.goto(BASE + query, wait_until="networkidle")
    await page.wait_for_timeout(1000)
    return b, page, errs

async def t_idle(p):
    """Idle rig stability: column rock-solid, sleeping engages."""
    b, page, errs = await new_page(p)
    await page.wait_for_timeout(2500)
    st = await page.evaluate("""()=>{ const w=__game.world; let n=0,top=99,ax=0;
      for(let i=0;i<w.count;i++){ if(!w.alive[i]||w.mat[i]!==0||w.x[i]<120||w.x[i]>140)continue;
        n++; top=Math.min(top,w.y[i]); ax+=w.x[i]; }
      return {steel:n, top:+top.toFixed(1), avgX:+(ax/n).toFixed(1), sleeping:w.sleeping, bodies:w.bodyCount}; }""")
    await page.screenshot(path=f"{SHOT}_idle.png")
    ok = st["steel"] == 360 and st["top"] == 5 and st["sleeping"]
    print(("PASS" if ok else "FAIL"), "IDLE", json.dumps(st), "errs:", errs)
    await b.close(); return ok

async def t_warnings(p):
    """Low power -> red arc + NEEDS MORE POWER chip + disabled FIRE."""
    b, page, errs = await new_page(p)
    out = []
    for pw in (0, 5, 40, 300):
        await page.evaluate(f"()=>__game.setPower({pw})")
        await page.wait_for_timeout(120)  # syncHud runs on rAF — let it tick
        st = await page.evaluate(f"""()=>({{power:{pw}, valid:__game.aim.valid, warn:__game.aim.warn,
                disabled:document.getElementById('fire-btn').disabled}})""")
        out.append(st)
    ok = (not out[0]["valid"] and "NEEDS MORE POWER" in (out[0]["warn"] or "")
          and out[0]["disabled"] and out[3]["valid"] and not out[3]["disabled"])
    print(("PASS" if ok else "FAIL"), "WARNINGS", json.dumps(out), "errs:", errs)
    await b.close(); return ok

async def t_flat(p):
    """FLAT plate: perforation, plate standing, SPENT, no ricochet."""
    b, page, errs = await new_page(p)
    await page.click("#fire-btn")
    saw = set()
    for k in range(16):
        await page.wait_for_timeout(150)
        st = await page.evaluate("()=>__game.projectile&&__game.projectile.phase")
        if st: saw.add(st)
    await page.wait_for_timeout(1200)
    st = await page.evaluate("""()=>{ const w=__game.world; let standing=0,top=99;
      for(let i=0;i<w.count;i++){ if(!w.alive[i]||w.mat[i]!==0)continue;
        if(w.x[i]>120&&w.x[i]<140&&w.y[i]<70){standing++; top=Math.min(top,w.y[i]);} }
      return {standing, top:+top.toFixed(1), bodies:w.bodyCount}; }""")
    await page.screenshot(path=f"{SHOT}_flat.png")
    ok = st["standing"] > 200 and "RICOCHET" not in saw and "PERFORATED" in saw
    print(("PASS" if ok else "FAIL"), "FLAT", json.dumps(st), "phases:", sorted(saw), "errs:", errs)
    await b.close(); return ok

async def t_angled(p):
    """ANGLED 65deg: ricochet + grind + gouge, no perforation."""
    b, page, errs = await new_page(p, "?scene=angled&angle=-0.12")
    await page.screenshot(path=f"{SHOT}_angled_aim.png")
    await page.click("#fire-btn")
    saw = set()
    for k in range(16):
        await page.wait_for_timeout(150)
        st = await page.evaluate("()=>__game.projectile&&__game.projectile.phase")
        if st: saw.add(st)
    await page.wait_for_timeout(1500)
    await page.screenshot(path=f"{SHOT}_angled_settle.png")
    ok = "RICOCHET" in saw and "PERFORATED" not in saw
    print(("PASS" if ok else "FAIL"), "ANGLED", "phases:", sorted(saw), "errs:", errs)
    await b.close(); return ok

async def t_fx(p):
    """Trail, sparks, embers, smoke, molten; slow-mo toggle."""
    b, page, errs = await new_page(p)
    await page.click("#slow-btn")
    await page.click("#fire-btn")
    await page.wait_for_timeout(300)
    tr = await page.evaluate("()=>(__game.projectile.trail||[]).length")
    slow = await page.evaluate("()=>__loop.timeScale")
    await page.screenshot(path=f"{SHOT}_trail.png")
    await page.evaluate("()=>__game.setSlow(false); __loop.timeScale=1;")
    await page.wait_for_timeout(600)  # sample inside the spark lifetime window
    fx = await page.evaluate("""()=>{ const c={}; for(const p of __game.particles) c[p.type]=(c[p.type]||0)+1; return c; }""")
    ok = tr > 5 and slow == 0.25 and fx.get("spark", 0) > 5
    print(("PASS" if ok else "FAIL"), "FX", "trail:", tr, "slow:", slow, json.dumps(fx), "errs:", errs)
    await b.close(); return ok

async def t_wood_fire(p):
    """Wood ignition: charring + flames above 280/420 temp."""
    b, page, errs = await new_page(p)
    await page.evaluate("()=>{ const w=__game.world; for(let i=0;i<w.count;i++) if(w.mat[i]===1) w.temp[i]=600; }")
    await page.wait_for_timeout(600)
    st = await page.evaluate("""()=>{ const w=__game.world; let charred=0,flames=0;
      for(let i=0;i<w.count;i++){ if(w.mat[i]===1&&w.colOvr[i]) charred++; }
      for(const p of __game.particles){ if(p.type==='flame') flames++; }
      return {charred, flames}; }""")
    await page.screenshot(path=f"{SHOT}_fire.png")
    ok = st["charred"] > 0 and st["flames"] > 0
    print(("PASS" if ok else "FAIL"), "WOODFIRE", json.dumps(st), "errs:", errs)
    await b.close(); return ok

async def t_menu_reset(p):
    """Pause modal freezes sim; reset rebuilds the world."""
    b, page, errs = await new_page(p)
    await page.click("#fire-btn")
    await page.wait_for_timeout(400)
    await page.click("#menu-btn")
    await page.wait_for_timeout(150)
    menu = await page.evaluate("""()=>({open:!document.getElementById('menu-overlay').classList.contains('hidden'),
      frozen:__loop.timeScale===0})""")
    await page.screenshot(path=f"{SHOT}_menu.png")
    await page.click("#menu-retry")
    await page.wait_for_timeout(300)
    rs = await page.evaluate("""()=>{ const w=__game.world; let steel=0;
      for(let i=0;i<w.count;i++){ if(w.mat[i]===0) steel++; }
      return {steel, projectile:!!__game.projectile}; }""")
    ok = menu["open"] and menu["frozen"] and rs["steel"] == 369 and not rs["projectile"]
    print(("PASS" if ok else "FAIL"), "MENU/RESET", json.dumps(menu), json.dumps(rs), "errs:", errs)
    await b.close(); return ok

async def t_archetypes(p):
    """T3.3: HE detonates radially, SOFT squashes/lodges without perforating,
    HEAT burns then fires a jet, HESH scabs the back face."""
    ok_all, out = True, {}

    # HE — radial blast consumes the shell, big radial pixel loss
    b, page, errs = await new_page(p, "?round=HE_BLAST&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(1800)
    he = await page.evaluate("""()=>{ const w=__game.world; let steel=0,debris=0;
      for(let i=0;i<w.count;i++){ if(!w.alive[i])continue; if(w.mat[i]===0)steel++; if(w.mat[i]===5)debris++; }
      return {steel, debris, phase:__game.projectile&&__game.projectile.phase,
              det:!!__game._dbg.detonated}; }""")
    await page.screenshot(path=f"{SHOT}_he.png")
    ok_he = he["det"] and he["phase"] in ("DETONATED", "SPENT") and he["steel"] < 330
    out["HE"] = he; ok_all &= ok_he
    await b.close()

    # SOFT — squash: lodges or deflects, NEVER perforates the flat plate
    b, page, errs = await new_page(p, "?round=SOFT_NOSE&power=300")
    await page.click("#fire-btn")
    saw = set()
    for k in range(14):
        await page.wait_for_timeout(150)
        st = await page.evaluate("()=>__game.projectile&&__game.projectile.phase")
        if st: saw.add(st)
    soft = await page.evaluate("()=>({phase:__game.projectile&&__game.projectile.phase})")
    await page.screenshot(path=f"{SHOT}_soft.png")
    ok_soft = "PERFORATED" not in saw and ("LODGED" in saw or "SPENT" in saw or "DEFLECTED" in saw
              or soft["phase"] in ("LODGED", "SPENT"))
    out["SOFT"] = {"phases": sorted(saw)}; ok_all &= ok_soft
    await b.close()

    # HEAT — burn-in-place then a white jet punches through the flat plate
    b, page, errs = await new_page(p, "?round=HEAT_ROUND&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(2500)
    heat = await page.evaluate("""()=>{ const w=__game.world; let steel=0;
      for(let i=0;i<w.count;i++){ if(w.alive[i]&&w.mat[i]===0)steel++; }
      return {steel, jet:__game._dbg.jet||null, jets:__game.jets.length,
              phase:__game.projectile&&__game.projectile.phase}; }""")
    await page.screenshot(path=f"{SHOT}_heat.png")
    ok_heat = heat["jet"] == "jet" and heat["steel"] < 360
    out["HEAT"] = heat; ok_all &= ok_heat
    await b.close()

    # HESH — no front hole, but a scab burst off the back face
    b, page, errs = await new_page(p, "?round=HESH_ROUND&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(1800)
    hesh = await page.evaluate("""()=>({scab:__game._dbg.scab||0,
      phase:__game.projectile&&__game.projectile.phase})""")
    await page.screenshot(path=f"{SHOT}_hesh.png")
    ok_hesh = hesh["scab"] > 0
    out["HESH"] = hesh; ok_all &= ok_hesh
    await b.close()

    print(("PASS" if ok_all else "FAIL"), "ARCHETYPES", json.dumps(out))
    return ok_all

async def t_patterns(p):
    """T2.2/T2.3: brittle cone + rubble, chevron gouge scoring, smolder phase,
    HESH scab crumble, exit-slab ejection. Time is fast-forwarded by driving
    __game.update(1/240) synchronously where the phenomenon is slow."""
    ok_all, out = True, {}

    # BRITTLE CONE — AP into the concrete column of the 6-material wall:
    # fracture cone behind the breach + rubble chip events.
    print("  PATTERNS: brittle…", flush=True)
    b, page, errs = await new_page(p, "?scene=wall&round=AP_SOLID_SHOT&power=300")
    await page.evaluate("()=>__game.setAimAngle(Math.atan2(46-79, 103-9))")
    await page.click("#fire-btn")
    await page.wait_for_timeout(2600)
    brittle = await page.evaluate("""()=>{ const w=__game.world;
      let conc=0, chips=0;
      for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===2) conc++;
      for(const pt of __game.particles) if(pt.type==='chip') chips++;
      return {conc, rubble:__game._dbg.rubble||0, chips}; }""")
    await page.screenshot(path=f"{SHOT}_brittle.png")
    ok_b = brittle["rubble"] >= 3 and brittle["conc"] <= 350  # 360 poured; cone must shatter ≥10
    out["BRITTLE"] = brittle; ok_all &= ok_b
    await b.close()

    # CHEVRON — ricochet grind on the 65° plate scores V-marks along the path
    print("  PATTERNS: chevron…", flush=True)
    b, page, errs = await new_page(p, "?scene=angled&angle=-0.12&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(2600)
    chev = await page.evaluate("""()=>{ const w=__game.world; let marks=0;
      for(let i=0;i<w.count;i++) if(w.alive[i]&&w.colOvr[i]==='#2E3A55') marks++;
      return {marks, n:__game._dbg.chevrons||0}; }""")
    await page.screenshot(path=f"{SHOT}_chevron.png")
    ok_c = chev["marks"] >= 3 and chev["n"] >= 1
    out["CHEVRON"] = chev; ok_all &= ok_c
    await b.close()

    # SMOLDER — inject 600° into a plate pixel, fast-forward ~4 game-s: it must
    # arm a 25 s smolder as it cools under 140°; smolder then decays to 0.
    b, page, errs = await new_page(p, "?scene=range")
    await page.wait_for_timeout(300)
    smol = await page.evaluate("""()=>{ const w=__game.world;
      let id=-1; for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===0){ id=i; break; }
      w.temp[id]=600; w.peakTemp[id]=600;
      for(let k=0;k<240*4;k++) __game.update(1/240);       // 4 game-s: 600→~66°
      const armed = w.smolder[id];
      for(let k=0;k<240*25;k++) __game.update(1/240);      // full smolder burn-out
      return {armed:+armed.toFixed(1), after:+w.smolder[id].toFixed(2),
              temp:Math.round(w.temp[id])}; }""")
    ok_s = smol["armed"] > 20 and smol["after"] == 0
    out["SMOLDER"] = smol; ok_all &= ok_s
    await b.close()

    # SCAB CRUMBLE — HESH on the flat plate, then ~3 game-s of crumble
    print("  PATTERNS: crumble…", flush=True)
    b, page, errs = await new_page(p, "?round=HESH_ROUND&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(2200)
    crumb = await page.evaluate("""()=>{
      for(let k=0;k<240*3;k++) __game.update(1/240);
      return {scab:__game._dbg.scab||0, crumbled:__game._dbg.crumbled||0,
              zones:__game.crumblers.length}; }""")
    await page.screenshot(path=f"{SHOT}_crumble.png")
    ok_cr = crumb["scab"] > 0 and crumb["crumbled"] >= 3
    out["CRUMBLE"] = crumb; ok_all &= ok_cr
    await b.close()

    # EXIT SLAB — AP perforation ejects a bonded tumbling slab off the exit face
    print("  PATTERNS: slab…", flush=True)
    b, page, errs = await new_page(p, "?round=AP_SOLID_SHOT&power=300")
    await page.click("#fire-btn")
    await page.wait_for_timeout(2000)
    slab = await page.evaluate("""()=>{
      const w=__game.world; let grey=0;
      for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===5&&w.colOvr[i]==='#8E9AA8') grey++;
      return {slab:__game._dbg.slab||0, grey,
              phase:__game.projectile&&__game.projectile.phase}; }""")
    await page.screenshot(path=f"{SHOT}_slab.png")
    ok_sl = slab["slab"] >= 3 and slab["grey"] >= 3
    out["SLAB"] = slab; ok_all &= ok_sl
    await b.close()

    print(("PASS" if ok_all else "FAIL"), "PATTERNS", json.dumps(out))
    return ok_all

from suites_t4_t9 import t_t4_fx, t_t53_inflight, t_t6_ui, t_t7_preview, t_t8_progress, t_t95_catalog, t_t96_safari, t_t97_mobile, t_t98_impact

async def main():
    async with async_playwright() as p:
        results = []
        for t in (t_idle, t_warnings, t_flat, t_angled, t_fx, t_wood_fire, t_menu_reset, t_archetypes, t_patterns,
                  t_t4_fx, t_t53_inflight, t_t6_ui, t_t7_preview, t_t8_progress, t_t95_catalog, t_t96_safari, t_t97_mobile, t_t98_impact):
            try: results.append(await t(p))
            except Exception as e:
                print("ERROR", t.__name__, e); results.append(False)
        print("=" * 40)
        print(f"{sum(results)}/{len(results)} suites passed")
        sys.exit(0 if all(results) else 1)

asyncio.run(main())
