"""Probe world geometry along the HEAT jet path + one manual damageAt test."""
import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 1280, "height": 590})
        await page.goto("http://localhost:8317/index.html?round=HEAT_ROUND&power=300")
        await page.wait_for_timeout(400)
        geo = await page.evaluate("""()=>{
          const w=__game.world; const rows={};
          for(let i=0;i<w.count;i++){ if(!w.alive[i]||w.mat[i]!==0)continue;
            const x=Math.round(w.x[i]), y=Math.round(w.y[i]);
            (rows[y]=rows[y]||[]).push(x); }
          const out={};
          for(const y of Object.keys(rows).sort((a,b)=>a-b)){
            const xs=rows[y].sort((a,b)=>a-b);
            out[y]=xs[0]+'..'+xs[xs.length-1]+' n='+xs.length; }
          return out; }""")
        print("STEEL GEOMETRY:", json.dumps(geo))
        await page.click("#fire-btn")
        await page.wait_for_timeout(1600)
        probe = await page.evaluate("""()=>{
          const g=__game, w=g.world, p=g.projectile;
          // manual damageAt right at the contact point — does it destroy?
          const before = (()=>{let s=0;for(let i=0;i<w.count;i++)if(w.alive[i]&&w.mat[i]===0)s++;return s;})();
          const n1 = w.damageAt(p.contactX, p.contactY+2, 1.2, 10, 0, 0, 1, 40);
          const n2 = w.damageAt(p.contactX, p.contactY+5, 1.2, 30, 0, 0, 1, 40);
          const after = (()=>{let s=0;for(let i=0;i<w.count;i++)if(w.alive[i]&&w.mat[i]===0)s++;return s;})();
          // sample integrity along the jet column x=127
          const col=[];
          for(let i=0;i<w.count;i++){ if(!w.alive[i]||w.mat[i]!==0)continue;
            if(Math.abs(w.x[i]-127)<0.8&&w.y[i]>50&&w.y[i]<100)
              col.push({x:+w.x[i].toFixed(1),y:+w.y[i].toFixed(1),integ:+w.integrity[i].toFixed(1),temp:Math.round(w.temp[i])}); }
          return {before, after, n1, n2, col: col.slice(0,20),
                  dbg:g._dbg, jets:g.jets.map(j=>({x:+j.x.toFixed(1),y:+j.y.toFixed(1),dead:j.dead}))}; }""")
        print("PROBE:", json.dumps(probe, indent=1))
        await b.close()

asyncio.run(main())
