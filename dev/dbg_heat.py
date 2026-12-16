"""Debug HEAT jet: track jet head positions + steel count per frame."""
import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 1280, "height": 590})
        await page.goto("http://localhost:8317/index.html?round=HEAT_ROUND&power=300")
        await page.wait_for_timeout(400)
        await page.click("#fire-btn")
        for k in range(16):
            await page.wait_for_timeout(200)
            st = await page.evaluate("""()=>{
              const g=__game, w=g.world, p=g.projectile;
              let steel=0; for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===0)steel++;
              return {phase:p&&p.phase, burnT:p&&+p.burnT?.toFixed(2),
                jetFired:p&&p.jetFired, dbg:g._dbg.jet||null,
                contact:p&&[+p.contactX?.toFixed(1),+p.contactY?.toFixed(1)],
                jets:g.jets.map(j=>({x:+j.x.toFixed(1),y:+j.y.toFixed(1),
                  t:+j.traveled.toFixed(1),dead:j.dead})),
                steel}; }""")
            print(k, json.dumps(st))
        await b.close()

asyncio.run(main())
