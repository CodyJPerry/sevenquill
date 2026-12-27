// Pictures of every main state. Run after a build: node shots.mjs [filter]
import { createRequire } from 'module'; const { chromium } = createRequire('/home/user/')('playwright');
import { createServer } from 'http'; import fs from 'fs'; import path from 'path';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const srv=createServer((q,r)=>{const f='dist'+(q.url==='/'?'/index.html':q.url);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(4312);
const b=await chromium.launch(), errs=[], only=process.argv[2]; fs.mkdirSync('/tmp/e',{recursive:true});
await Promise.all([[1360,850],[375,812]].map(async([w,h])=>{
  const run=async(name,steps,url='')=>{ if(only&&!name.match(only))return; const p=await b.newPage({viewport:{width:w,height:h},hasTouch:w<500}); p.setDefaultTimeout(6000); p.on('pageerror',e=>errs.push(name+String(e))); p.on('console',m=>m.type()==='error'&&errs.push(name+m.text()));
    await p.goto('http://localhost:4312/'+url); await p.waitForTimeout(500); const c=t=>p.getByRole('button',{name:t}).first().click();
    try{await steps(p,c)}catch(e){errs.push(name+w+' '+String(e).slice(0,300))} await p.screenshot({path:`/tmp/e/${name}-${w}.png`}); await p.close(); };
  const go=async(p,c)=>{await c('Start writing');await p.waitForTimeout(1100)};
  const write=async(p,f,t)=>{await p.locator(`.editor [data-f="${f}"]`).click();await p.keyboard.press('ControlOrMeta+a');await p.keyboard.type(t);await p.keyboard.press('Enter')};
  await run('visit',async()=>{}); await run('logo',async()=>{},'#logo');
  await run('edit',async(p,c)=>{await go(p,c);await p.waitForTimeout(4200)});
  await run('line',async(p,c)=>{await go(p,c);await p.locator('.editor [data-f="hero.title"]').click()});
  await run('wrote',async(p,c)=>{await go(p,c);await write(p,'hero.body','Bring a coat. The fires do the rest.');await p.waitForTimeout(300)});
  await run('stack',async(p,c)=>{await go(p,c);await write(p,'hero.body','Bring a coat. The fires do the rest.');await c('Pull it apart');await p.waitForTimeout(1200);await p.getByRole('switch',{name:'Show Sam’s sheet'}).first().click();await p.waitForTimeout(500)});
  await run('front',async(p,c)=>{await go(p,c);await c('Pull it apart');await p.waitForTimeout(900);await c(/^Bring Claude/);await p.waitForTimeout(1100)});
  await run('publish',async(p,c)=>{await go(p,c);await p.getByRole('switch',{name:'Show Sam’s sheet'}).last().click();await c('Publish');await p.waitForTimeout(300)});
  await run('live',async(p,c)=>{await go(p,c);await c('Publish');await c('Publish to everyone');await c(/ive page$/)});
  await run('past',async(p,c)=>{await go(p,c);await p.getByRole('slider').focus();for(let i=0;i<3;i++)await p.keyboard.press('ArrowLeft');await p.waitForTimeout(300)});
  await run('offline',async(p,c)=>{await go(p,c);await c('Lose the connection');await write(p,'hero.body','Bring a coat.');await p.waitForTimeout(200);await p.evaluate(()=>scrollTo(0,0))});
  await run('twelve',async(p,c)=>{await go(p,c);await c('12 people');await p.waitForTimeout(900);await c('Pull it apart');await p.waitForTimeout(1300);await p.evaluate(()=>scrollTo(0,0))});
  await run('older',async(p,c)=>{await go(p,c);await c('12 people');await p.waitForTimeout(900);await c('Pull it apart');await p.waitForTimeout(1000);await c(/^Open 6 others/);await p.waitForTimeout(1300);await p.evaluate(()=>scrollTo(0,0))});
}));
console.log(errs.join('\n')||'no errors'); await b.close(); srv.close();
