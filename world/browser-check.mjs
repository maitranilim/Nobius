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
    assert(jpeg.length > 9000, "Unexpectedly small frame");
    // Keep a compact inline still available to CI clients without artifact access.
    const thumb=jpeg;
    for(let i=0;i<thumb.length;i+=2400)
      console.log("frame-"+name+" "+thumb.subarray(i,i+2400).toString("base64"));
  };
  await capture("arrival");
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
  await page.evaluate(() => {
    document.querySelector("#action").click();
    window.drawScene(performance.now()+115);
  });
  await capture("eye");
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => window.drawScene(performance.now()+650));
  await capture("portrait");
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
