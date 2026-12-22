import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";

mkdirSync("review", {recursive:true});
const browser = await chromium.launch({
  channel:"chrome", headless:true,
  args:["--enable-webgl","--enable-unsafe-swiftshader","--use-angle=swiftshader"]
});
try {
  const page = await browser.newPage({viewport:{width:960,height:540}});
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", err => { errors.push(err.message); console.error(err.message); });
  page.on("console", m => {
    if(m.type()==="error"){ errors.push(m.text()); console.error(m.text()); }
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href+"#stormfront", {timeout:120000});
  await page.waitForSelector("#ui:not([hidden])");
  assert.equal(await page.locator("h1").textContent(), "Stormfront");
  const capture = async name => {
    const jpeg = await page.screenshot({type:"jpeg",quality:72,path:"review/"+name+".jpg"});
    assert(jpeg.length > 9000, "Unexpectedly small "+name+" frame ("+jpeg.length+" bytes)");
    // Keep a compact inline still available to CI clients without artifact access.
    const thumb=jpeg;
    for(let i=0;i<thumb.length;i+=2400)
      console.log("frame-"+name+" "+thumb.subarray(i,i+2400).toString("base64"));
  };
  await capture("arrival");
  await page.evaluate(()=>new Promise(done=>{let n=0;function settle(){ if(++n>=8) done();else requestAnimationFrame(settle); }settle(); }));
  const samples=await page.evaluate(()=>new Promise(resolve=>{
    const t=[];
    function step(ts){ t.push(ts); if(t.length<10)requestAnimationFrame(step); else resolve(t.slice(1).map((v,i)=>Math.round((v-t[i])*100)/100)); }
    requestAnimationFrame(step);
  }));
  console.log("Chrome frame intervals (software WebGL, ms)",JSON.stringify(samples));
  await page.keyboard.press("f");
  await page.keyboard.press("f");
  // Step the actual application RAF one frame at a time so slow software
  // rasterizers can capture the discharge before its short flash decays.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = fn => {
      if(fn.name !== "frame") return raf.call(window,fn);
      window.drawScene = fn;
    };
  });
  await page.waitForFunction(() => !!window.drawScene);
  console.log("Canvas after adaptation",await page.locator("canvas").evaluate(c=>[c.width,c.height]));
  const click = s => page.locator(s).click();
  const press = key => page.keyboard.press(key);
  const step = (ms=940) => page.evaluate(offset=>window.drawScene(performance.now()+offset),ms);
  await click("#menu");
  assert(await page.locator("#drawer").isVisible());
  assert.equal(await page.locator("#places button").count(),9);
  await capture("map");
  await click("#mix");
  await click("#power");
  assert.equal(await page.locator("#power").getAttribute("aria-pressed"),"false");
  await click("#power");
  await click("#mix");
  await press("Escape");
  await press("n");
  assert.equal(await page.locator("#phase").getAttribute("aria-pressed"),"true");
  await click("#phase");
  await click("#keys");
  assert(await page.locator("#shortcuts").isVisible());
  await press("Escape");
  // Wait out any automatic strike before exercising the manual channel.
  await step(0);
  await page.waitForTimeout(1250);
  await press("m");
  await click("#action");
  await step(115);
  await capture("eye");
  assert.match(await page.locator("#journal").textContent(),/1 \/ 9/);
  await page.setViewportSize({width:390,height:844});
  // Resize events are asynchronous. Wait for the renderer to change its
  // drawing buffer before stepping the suspended animation.
  await page.waitForFunction(()=>document.querySelector("canvas").clientHeight===844);
  await step(650);
  await capture("portrait");
  await page.mouse.move(190,660);
  await page.mouse.down();
  await page.waitForSelector("#ui.tracing");
  const target=await page.locator("#places button").first().boundingBox();
  await page.mouse.move(target.x+target.width/2,target.y+target.height/2);
  await page.mouse.up();
  await step();
  assert.equal(await page.locator("h1").textContent(),"Amber Shelf");
  assert(await page.locator("#drawer").isHidden());
  await click("#menu");
  await click("#places button:nth-child(9)");
  await step();
  assert.equal(await page.locator("h1").textContent(),"Lumen Vale");
  await press("7");
  await step();
  await press("Space");
  assert(await page.locator("#relay").isVisible());
  await click("#closeRelay");
  await press("3");
  await step();
  assert.equal(await page.locator("h1").textContent(),"Stormfront");
  assert.equal(new URL(page.url()).hash,"#stormfront");
  await press("m");
  await capture("mobile");
  await click("#hide");
  await press("Escape");
  assert(await page.locator("#ui").isVisible());
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
