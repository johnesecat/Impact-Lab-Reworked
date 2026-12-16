"""Fine-grained jet sweep probe: per-tick destroyed + wall pixel integrity."""
import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 1280, "height": 590})
        await page.goto("http://localhost:8317/index.html?round=HEAT_ROUND&power=300")
        await page.wait_for_timeout(400)
        await page.click("#fire-btn")
        for k in range(9):
            await page.wait_for_timeout(180)
            st = await page.evaluate("""()=>{
              const g=__game, w=g.world, p=g.projectile;
              let steel=0; for(let i=0;i<w.count;i++) if(w.alive[i]&&w.mat[i]===0)steel++;
              return {phase:p&&p.phase, burnT:p&&+p.burnT?.toFixed(2),
                jets:g.jets.map(j=>({x:+j.x.toFixed(1),y:+j.y.toFixed(1),
                  t:+j.traveled.toFixed(1),d:j.destroyed||0,dead:j.dead})),
                steel}; }""")
            print(k, json.dumps(st))
        # inspect wall pixels in the jet corridor y 50..55, x 127..133
        col = await page.evaluate("""()=>{
          const w=__game.world; const out=[];
          for(let i=0;i<w.count;i++){ if(!w.alive[i])continue;
            if(w.x[i]>126.5&&w.x[i]<134&&w.y[i]>49&&w.y[i]<56)
              out.push({m:w.mat[i],x:+w.x[i].toFixed(1),y:+w.y[i].toFixed(1),
                ig:+w.integrity[i].toFixed(1),tp:Math.round(w.temp[i])}); }
          out.sort((a,b)=>a.x-b.x||a.y-b.y); return out; }""")
        print(json.dumps(col))
        await b.close()

asyncio.run(main())
