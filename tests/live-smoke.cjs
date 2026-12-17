// Non-blocking network observation of already configured public source candidates.
// No credentials, geo workarounds or provider impersonation; no URLs in logs.
const fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright'),os=require('node:os'),path=require('node:path');
const lines=fs.readFileSync('channels.m3u','utf8').split(/\r?\n/),rows=[];let name;
for(const line of lines){if(line.startsWith('#EXTINF:'))name=line.split(',').at(-1).trim();else if(name&&line&&!line.startsWith('#')){rows.push({name,urls:[line.trim()]});name=null;}}
for(const line of fs.readFileSync('channel-backups.tsv','utf8').split(/\r?\n/)){const [name,...urls]=line.split('\t');const row=rows.find(x=>x.name===name);if(row)row.urls.push(...urls.filter(Boolean));}
function safe(u){try{const p=new URL(u);return ['http:','https:'].includes(p.protocol)&&!p.username&&!p.password&&!/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(p.hostname);}catch{return false;}}
async function check(u){try{const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Range:'bytes=0-4095'}});if(!r.ok){await r.body?.cancel();return 'HTTP '+r.status;}const reader=r.body.getReader();const {value}=await reader.read();await reader.cancel();const type=r.headers.get('content-type')||'',sample=Buffer.from(value||[]).toString('utf8',0,256);return /^#EXTM3U/.test(sample)||/mpegurl|video\//i.test(type)?'media response':'other response';}catch{return 'unreachable/redirect/timeout';}}
(async()=>{const queue=rows.slice(),report=[];await Promise.all(Array.from({length:10},async()=>{while(queue.length){const row=queue.shift(),urls=[...new Set(row.urls.filter(safe))];let statuses=[];for(const url of urls){const status=await check(url);statuses.push(status);if(status==='media response')break;}report.push({channel:row.name,status:statuses.includes('media response')?'media response':statuses.join(', ')||'no direct URL'});}}));report.sort((a,b)=>a.channel.localeCompare(b.channel));console.log('LIVE SOURCE OBSERVATIONS',JSON.stringify(report));console.log('MEDIA RESPONSE',report.filter(x=>x.status==='media response').length+'/'+rows.length);
const data=fs.mkdtempSync(path.join(os.tmpdir(),'iptv-live-')),origin='http://127.0.0.1:18195',child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'18195',IPTV_DATA_DIR:data,IPTV_PAIRING_KEY:'smoke-test'},stdio:'ignore'});let browser;
try{await new Promise(r=>setTimeout(r,1000));browser=await chromium.launch({...(fs.existsSync('/usr/bin/google-chrome')?{channel:'chrome'}:{}),headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage({viewport:{width:1280,height:720}});await page.route('**/hls.min.js',r=>r.fulfill({path:path.join(path.dirname(require.resolve('hls.js')),'hls.min.js'),contentType:'application/javascript'}));await page.goto(origin);await page.waitForFunction(()=>document.querySelectorAll('.channel-card').length>10);await page.locator('#search').fill('Aan TV');await page.locator('.channel-card').filter({hasText:'Aan TV'}).first().click();try{await page.waitForFunction(()=>{const v=document.querySelector('video');return v.videoWidth>0&&!v.paused&&v.currentTime>0.5;},{},{timeout:55000});console.log('AAN BROWSER PLAYBACK: PASS',await page.locator('video').evaluate(v=>v.videoHeight+'p'));await page.locator('#quality').click();const levels=await page.locator('#dialog-body button').allTextContents();console.log('AAN QUALITY OPTIONS',JSON.stringify(levels));const hd=levels.filter(x=>/^\d+p/.test(x)).sort((a,b)=>parseInt(b)-parseInt(a))[0];if(hd)await page.getByRole('button',{name:hd,exact:true}).click();else await page.locator('#dialog-back').click();await new Promise(r=>setTimeout(r,8000));console.log('AAN PLAYING RESOLUTION',await page.locator('video').evaluate(v=>v.videoHeight+'p'));
await page.locator('#settings').click();await page.getByRole('button',{name:'Channel sources',exact:true}).click();await page.getByRole('button',{name:'Set up recording / sync companion',exact:true}).click();await page.getByLabel('Pairing key').fill('smoke-test');await page.getByRole('button',{name:'Connect',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Companion connected'));for(let i=0;i<3;i++)await page.locator('#dialog-back').click();await page.locator('#record').click();await page.waitForFunction(()=>document.querySelector('#record').classList.contains('recording'));let received=false;for(let i=0;i<35;i++){const q=await fetch(origin+'/api/jobs',{headers:{'X-IPTV-Key':'smoke-test'}});const jobs=await q.json();if(jobs.some(j=>j.bytes>188*5)){received=true;break;}if(!jobs.length&&i>3)break;await new Promise(r=>setTimeout(r,1000));}console.log('AAN RECORD MEDIA RECEIVED',received);if(received)await new Promise(r=>setTimeout(r,5000));await page.locator('#record').click();await new Promise(r=>setTimeout(r,1000));console.log('AAN RECORD STATUS',await page.locator('#notice').textContent());let item;for(let i=0;i<30;i++){const r=await fetch(origin+'/api/library',{headers:{'X-IPTV-Key':'smoke-test'}});item=(await r.json()).find(x=>x.kind==='recording');if(item)break;await new Promise(r=>setTimeout(r,1000));}if(item){const file=path.join(data,item.id+'.'+item.ext);const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,height:format=duration','-of','json',file]).toString());console.log('AAN RECORD STOP AUTO-SAVE: PASS',JSON.stringify(info));}else console.log('AAN RECORD STOP AUTO-SAVE: NOT VERIFIED');}catch{console.log('AAN BROWSER PLAYBACK: NOT VERIFIED',await page.locator('#player-error').textContent());}}catch(e){console.log('AAN BROWSER PLAYBACK: runner error',e.name);}finally{if(browser)await browser.close();child.kill();fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.log('Network observation error',e.name);});

// Observe public player availability without credentials or custom headers.
(async()=>{
 let browser;
 try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage();
 await page.route('**/*',r=>r.request().url()==='http://127.0.0.1:18288/'?r.fulfill({contentType:'text/html',body:'<body></body>'}):r.continue());
 await page.goto('http://127.0.0.1:18288/');
 await Promise.all(['https://vidqueen.st/embed/movie/634649','https://vidqueen.st/embed/tv/1399/1/1','https://images.justwatch.com/poster/356486805/s332/the-man-with-the-bag.webp','https://vidiomoviebox.xyz/wefeed-h5api-bff/subject/play?subjectId=6830503706115863056&se=0&ep=0'].map(async u=>{
 const label=new URL(u).hostname+new URL(u).pathname;
 try{
 if(u.includes('subject/play')){console.log('PUBLIC CHECK',label,await page.evaluate(async url=>{const res=await fetch(url,{signal:AbortSignal.timeout(10000)});return [res.status,(await res.json()).data?.streams?.length||0]},u));return;}
 if(u.includes('justwatch')){console.log('PUBLIC CHECK',label,await page.evaluate(async url=>{const image=new Image();image.src=url;await image.decode();return image.naturalWidth},u));return;}
 const response=page.waitForResponse(r=>r.url()===u,{timeout:12000});
 await page.evaluate(url=>{const frame=document.createElement('iframe');frame.sandbox='allow-scripts allow-same-origin allow-presentation';frame.src=url;document.body.appendChild(frame)},u);
 console.log('PUBLIC CHECK',label,(await response).status());
 }catch(e){console.log('PUBLIC CHECK',label,e.name);}
 }));
 await page.waitForTimeout(3500);
 for(const frame of page.frames().slice(1))console.log('PROVIDER FRAME',new URL(frame.url()).hostname,await frame.locator('video').count());
 }catch(e){console.log('Observation unavailable',e.name);}finally{if(browser)await browser.close();}
})();
(async()=>{
 for(const [subjectId,ep] of [['3289215556452239184',28],['4646055293233816640',26]]){
 try{
 const r=await fetch('https://vidiomoviebox.xyz/wefeed-h5api-bff/subject/play?subjectId='+subjectId+'&se=1&ep='+ep,{signal:AbortSignal.timeout(8000)});
 console.log('PUBLIC CHECK drama episode',ep,r.status,(await r.json()).data?.streams?.length||0);
 }catch(e){console.log('PUBLIC CHECK drama',e.name);}
 }
})();
