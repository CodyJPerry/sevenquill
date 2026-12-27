// Walks the whole flow by mouse and by keyboard. Run after a build.
import { createRequire } from 'module'; const { chromium } = createRequire('/home/user/')('playwright');
import { createServer } from 'http'; import fs from 'fs'; import path from 'path'; import assert from 'assert';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const srv=createServer((q,r)=>{const f='dist'+(q.url==='/'?'/index.html':q.url);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(4313);
const b=await chromium.launch(), errs=[]; let bad=0;
const inside=p=>p.evaluate(()=>{const S=document.querySelector('.stage').getBoundingClientRect(),o=[];document.querySelectorAll('.sheet .film').forEach(e=>{const r=e.getBoundingClientRect();if(r.left<S.left-3||r.right>S.right+3||r.top<S.top-3||r.bottom>S.bottom+3)o.push(e.parentElement.className)});const t=[...document.querySelectorAll('.tab')].map(e=>e.getBoundingClientRect());t.forEach((a,i)=>{if(a.top<S.top-1||a.bottom>S.bottom+1||a.right>S.right+1)o.push('name cut '+i);t.forEach((c,j)=>{if(j>i&&a.top<c.bottom-1&&c.top<a.bottom-1)o.push('names overlap '+i+','+j)})});return o});
await Promise.all([[1360,850],[375,812],[375,667],[768,1024],[1024,700]].map(async([w,h])=>{ const at=`${w}x${h}`; try {
  const p=await b.newPage({viewport:{width:w,height:h}}); p.setDefaultTimeout(8000); p.on('pageerror',e=>errs.push(at+e)); p.on('console',m=>m.type()==='error'&&errs.push(at+m.text()));
  const btn=t=>p.getByRole('button',{name:t}).first(), wait=t=>p.waitForTimeout(t), wide=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sideways scroll');
  await p.goto('http://localhost:4313/'); await wait(500); await wide(); let o=await inside(p); assert(!o.length,'visit '+o);
  const sb=await btn('Start writing').boundingBox(); assert(sb.y+sb.height<=h,'start button below the fold');
  await btn('Start writing').click(); await wait(1000); await wide();
  // write by keyboard only, over somebody else's line
  await p.locator('main').focus(); await p.keyboard.press('Tab'); assert.equal(await p.evaluate(()=>document.activeElement.dataset.f),'hero.title');
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Fires at the square'); await p.keyboard.press('Enter'); await wait(100);
  assert.match(await p.locator('.bar [role=status]').textContent(),/kept underneath/); assert.equal(await p.locator('.editor [data-f="hero.title"]').textContent(),'Fires at the square');
  // escape keeps the old words
  await p.locator('.editor [data-f="hero.body"]').click(); await p.keyboard.type('zzz'); await p.keyboard.press('Escape'); assert(!(await p.locator('.editor [data-f="hero.body"]').textContent()).includes('zzz'));
  // add, move, remove
  await p.locator('.editor [data-f="stalls.title"]').click(); await btn('Add a note').click(); await wait(100); assert.equal(await p.locator('.editor [data-f="memo.title"]').textContent(),'A new note');
  await p.getByRole('toolbar').getByRole('button',{name:'Up',exact:true}).click(); await p.getByRole('toolbar').getByRole('button',{name:'Remove'}).click(); await wait(700);
  // the recording carries on, and says so when it covers your line
  await p.waitForFunction(()=>/One night/.test(document.querySelector('.editor [data-f="hero.title"]').textContent),null,{timeout:20000}); await wait(700); assert.match(await p.locator('.bar [role=status]').textContent(),/changed a line you wrote/);
  // history
  const sl=p.getByRole('slider'); await sl.focus(); await p.keyboard.press('Home'); await wait(100); assert.equal(await p.locator('.editor [data-f="hero.title"]').textContent(),'Winter Market'); await btn('Back to now').click();
  // apart by keyboard, tilt limits, sheet forward, switch, back
  await p.locator('main').focus(); await p.keyboard.press('Enter'); await wait(1000); for(let i=0;i<9;i++)await p.keyboard.press(i<4?'ArrowRight':'ArrowLeft'); await wait(900); o=await inside(p); assert(!o.length,'apart '+o);
  await p.keyboard.press('Enter'); assert(await p.locator('.stage.focus').count()); await wait(900); await p.keyboard.press('Escape'); assert(!await p.locator('.stage.focus').count());
  await p.getByRole('switch',{name:'Show Claude’s sheet'}).first().click(); await wait(300); assert.equal(await p.locator('.now [class~=title]').first().textContent().then(t=>/Fires at the square/.test(t)),true,'live page follows');
  // drag
  const s=await p.locator('.stage').boundingBox(), was=await p.locator('.sheet').first().getAttribute('style'); await p.mouse.move(s.x+60,s.y+s.height*.8); await p.mouse.down(); await p.mouse.move(s.x+150,s.y+s.height*.7,{steps:5}); await p.mouse.up(); await wait(800); assert.notEqual(was,await p.locator('.sheet').first().getAttribute('style')); assert(!await p.locator('.stage.focus').count(),'drag is not a tap');
  // fast change of mind
  await p.locator('main').focus(); await p.keyboard.press('Escape'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await wait(1100); assert(await p.locator('.editor:not(.shut)').count());
  // publish keeps Claude's work back
  await btn('Publish').click(); assert.match(await p.locator('dialog').textContent(),/Claude’s sheet is switched off/); await btn('Publish to everyone').click(); await btn(/ive page$/).click(); await wide(); assert.match(await p.locator('.live').textContent(),/Fires at the square/); await btn('Back to the draft').click(); await wait(300);
  await p.getByRole('button',{name:'Publish',exact:true}).click(); assert.match(await p.locator('dialog h2').textContent(),/already matches/); await p.keyboard.press('Escape');
  // twelve people
  for (const n of ['6 people','12 people']) { await p.getByRole('button',{name:n,exact:true}).click(); await wait(300); await btn('Pull it apart').click(); await wait(1200); for (let i=0;i<4;i++){ o=await inside(p); assert(!o.length,n+' '+o); await btn(i<2?'Turn right':'Turn left').click(); await wait(500);} if(n[0]==='1'){ await btn(/^Open 6 others/).click(); await wait(1100); o=await inside(p); assert(!o.length,'others '+o); assert.equal(await p.locator('.tab').count(),8);
      await p.getByRole('switch',{name:/6 others/}).click(); await wait(200); assert.match(await p.locator('.bar [role=status]').textContent(),/6 others are off/); await p.locator('aside .nm',{hasText:'Sam'}).click(); await wait(900); assert(await p.locator('.sheet.front.sam').count()); } await wide(); }
  // reduced motion arrives at once
  await p.getByLabel('Reduce motion').check(); await btn('Return the sheet').click(); await wait(60); const a=await p.locator('.sheet').last().getAttribute('style'); await wait(500); assert.equal(a,await p.locator('.sheet').last().getAttribute('style'));
  const tiny=await p.evaluate(()=>[...document.querySelectorAll('button,a,label,.nm')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height<24&&!e.classList.contains('sw')}).length); assert.equal(tiny,0);
  console.log(at,'ok'); await p.close();
} catch(e){bad++;console.log(at,'FAILED',String(e.stack).slice(0,600))} }));
console.log(errs.join('\n')||'no errors'); await b.close(); srv.close(); process.exit(bad?1:0);
