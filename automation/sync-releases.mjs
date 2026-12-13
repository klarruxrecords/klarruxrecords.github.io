import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=process.cwd(), base='https://klarruxrecords.github.io';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const exists=p=>fs.existsSync(path.join(root,p));
function write(p,s){const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});if(!exists(p)||read(p)!==s)fs.writeFileSync(f,s);}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[\s]+/g,' ').trim().replace(/\s*[-–—]\s*(single|ep)$/i,'');
const slug=s=>norm(s).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const label=s=>/\bklarrux records\b/i.test(s||'');
const validDate=s=>/^\d{4}-\d{2}-\d{2}/.test(s||'')&&Date.parse(s)<=Date.now();
const approved=(r,a,id)=>r.wrapperType==='collection'&&String(r.artistId)===String(id)&&norm(r.artistName)===norm(a.name)&&label(r.copyright)&&validDate(r.releaseDate)&&Number.isSafeInteger(r.collectionId)&&typeof r.collectionViewUrl==='string';
function link(url,hosts){try{let u=new URL(url);return u.protocol==='https:'&&hosts.includes(u.hostname)?u.href:null;}catch{return null;}}
async function itunes(endpoint,params){
 const u=new URL('https://itunes.apple.com/'+endpoint);u.search=new URLSearchParams({country:'US',...params}).toString();
 const r=await fetch(u,{signal:AbortSignal.timeout(25000),headers:{'Accept':'application/json'}});
 if(!r.ok)throw Error('iTunes '+r.status);const j=await r.json();if(!Array.isArray(j.results))throw Error('Unexpected API response');return j.results;
}
async function discover(a){
 let anchor;
 if(a.seed){anchor=(await itunes('lookup',{id:String(a.seed)})).find(r=>r.collectionId===a.seed&&norm(r.collectionName)===norm(a.seed_title)&&norm(r.artistName)===norm(a.name)&&label(r.copyright));}
 else {const matches=(await itunes('search',{term:a.name+' '+a.seed_title,entity:'album',limit:'50'})).filter(r=>norm(r.collectionName)===norm(a.seed_title)&&norm(r.artistName)===norm(a.name)&&label(r.copyright));const ids=new Set(matches.map(r=>r.artistId));if(ids.size===1)anchor=matches[0];}
 if(!anchor?.artistId)throw Error('Artist anchor not confirmed');
 const rows=await itunes('lookup',{id:String(anchor.artistId),entity:'album',limit:'200',sort:'recent'});
 return rows.filter(r=>approved(r,a,anchor.artistId)).map(r=>({artist:a.slug,title:r.collectionName.replace(/\s*[-–—]\s*(Single|EP)$/i,''),date:r.releaseDate.slice(0,10),kind:/\s[-–—]\sEP$/i.test(r.collectionName)?'EP':r.trackCount===1?'Single':'Album',appleId:r.collectionId,links:{'Apple Music':link(r.collectionViewUrl,['music.apple.com','itunes.apple.com'])}})).filter(r=>r.links['Apple Music']);
}
const placeholder='/assets/covers/auto-release-placeholder.svg';
function insertOnce(s,marker,addition){if(s.split(marker).length!==2)throw Error('Expected exactly one marker: '+marker);return s.replace(marker,marker+addition);}
function replaceOnce(s,re,f){const matches=[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];if(matches.length!==1)throw Error('Expected one match for '+re);return s.replace(re,f);}
function catalogCards(s){return [...s.matchAll(/<a class="feature catalog-card" href="([^"]+)"[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>[\s\S]*?<\/a>/g)].map(m=>({url:m[1],title:m[2].replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>')}));}
function image(a,r){return '<img src="'+placeholder+'" alt="'+esc(a.name+' — '+r.title)+'" width="800" height="800" loading="lazy" decoding="async">';}
function card(a,r,url){return '<a class="feature catalog-card" href="'+url+'" data-genre="'+esc(a.genre)+'" data-search="'+esc(a.name+' '+r.title+' '+a.genre)+'">'+image(a,r)+'<span class="feature-info"><small>'+esc(a.name)+'</small><strong>'+esc(r.title)+'</strong><span>'+esc(a.genre)+'</span><span>Explore release ↗</span></span></a>';}
function artistCard(a,r,url){return '<article class="card"><a href="'+url+'" aria-label="'+esc('Open '+r.title)+'"><div class="art">'+image(a,r)+'</div></a><div class="card-body"><div class="card-top"><h3><a href="'+url+'">'+esc(r.title)+'</a></h3><a class="go" href="'+url+'" aria-label="Open release">↗</a></div><div class="single">'+esc(r.kind+' · '+a.name)+'</div><a class="release-listen-link" href="'+url+'">Explore release ↗</a></div></article>';}
function releasePage(a,r,url){
 const title=esc(r.title),name=esc(a.name),canonical=base+url;
 const buttons=Object.entries(r.links).filter(([n,u])=>link(u,['music.apple.com','itunes.apple.com','music.amazon.com','music.amazon.com.au','music.amazon.co.jp','open.spotify.com','music.youtube.com'])).map(([n,u])=>'<a class="button" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(n)+' ↗</a>').join('');
 if(!buttons)throw Error('No approved service URL');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' — '+name+' | KLARRUX Records</title><meta name="description" content="'+esc('Official music links for '+r.title+' by '+a.name)+'"><link rel="canonical" href="'+canonical+'"><meta property="og:title" content="'+title+' — '+name+'"><meta property="og:url" content="'+canonical+'"><link rel="icon" href="/assets/favicon.svg"><script defer src="/assets/analytics.js"></script><style> *{box-sizing:border-box}body{margin:0;background:#0b0d10;color:#f2f2f2;font:16px system-ui,sans-serif}header,main,footer{max-width:920px;margin:auto;padding:24px}header,footer{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ffffff25;gap:12px}a{color:inherit;text-decoration:none}a:focus-visible{outline:2px solid #dfc398;outline-offset:4px}header img{width:120px}.back{color:#b5bec8;font-size:14px}.detail{display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:center;margin:28px 0}.art{width:100%;border:1px solid #ffffff25;border-radius:14px}.eyebrow,small{color:#dfc398;letter-spacing:.12em;text-transform:uppercase;font-size:12px}h1{font:normal clamp(32px,6vw,62px) Georgia,serif;margin:12px 0}p{color:#b5bec8}.buttons{display:grid;gap:12px}.button{display:block;border:1px solid #ffffff35;border-radius:8px;background:#171e27;padding:16px}.button:hover{border-color:#dfc398}footer{margin-top:32px;border-top:1px solid #ffffff25;border-bottom:0;font-size:12px;color:#b5bec8;flex-wrap:wrap}@media(max-width:620px){.detail{grid-template-columns:1fr}}</style></head><body><header><a href="/"><img src="/assets/klarrux-logo.svg" alt="KLARRUX Records"></a><small>Smart Links</small></header><main><a class="back" href="/'+a.slug+'/">← All '+name+' releases</a><section class="detail"><img class="art" src="'+placeholder+'" alt="Release artwork placeholder"><div><div class="eyebrow">Official release · '+esc(r.kind)+'</div><h1>'+title+'</h1><p>'+name+' · '+esc(r.date)+'</p></div></section><h2>Listen</h2><div class="buttons">'+buttons+'</div><h2>Artist links</h2><div class="buttons"><a class="button" href="/'+a.slug+'/follow/">Follow artist ↗</a><a class="button" href="/'+a.slug+'/support/">Support artist ↗</a></div></main><footer><a href="/">KLARRUX Records</a><a href="/privacy/">Privacy Policy</a><a href="/contact/">Contact</a></footer></body></html>\n';
}
function syncOne(a,r){
 let home=read('index.html');const all=catalogCards(home);const known=all.find(c=>c.url.startsWith('/'+a.slug+'/')&&norm(c.title)===norm(r.title));
 if(known){console.log('Already listed: '+a.name+' / '+r.title);return false;}
 const part=slug(r.title)||('release-'+r.appleId);if(!/^[a-z0-9-]+$/.test(part))throw Error('Invalid slug');
 let url='/'+a.slug+'/'+part+'/';if(exists(url.slice(1)+'index.html'))throw Error('Existing page collision: '+url);
 const artistPath=a.slug+'/index.html';let artist=read(artistPath);let sitemap=read('sitemap.xml');
 const artistCount=all.filter(c=>c.url.startsWith('/'+a.slug+'/')).length+1,total=all.length+1;
 home=insertOnce(home,'<div class="release-grid catalog-grid" id="catalog-grid">',card(a,r,url));
 home=replaceOnce(home,/<span><strong>\d+<\/strong> releases<\/span>/, '<span><strong>'+total+'</strong> releases</span>');
 home=replaceOnce(home,/<h2 id="catalog-title">Full music catalog<\/h2><span class="tag">\d+ releases<\/span>/,'<h2 id="catalog-title">Full music catalog</h2><span class="tag">'+total+' releases</span>');
 const re=new RegExp('(<a class="card live" href="'+a.slug+'/">[\\s\\S]*?<p>[^<]*? / )\\d+ (?:singles?|releases)(</p>)');
 home=replaceOnce(home,re,(_,p,q)=>p+artistCount+' releases'+q);
 // Subsequent additions accept the updated "releases" label.
 artist=replaceOnce(artist,/(<h2 id="releases-title">Discography<\/h2><span>)\d+ RELEASES?(<\/span><\/div><div class="grid">)/,(_,p,q)=>p+String(artistCount).padStart(2,'0')+' RELEASES'+q+artistCard(a,r,url));
 sitemap=replaceOnce(sitemap,/<\/urlset>/,'  <url><loc>'+base+url+'</loc></url>\n</urlset>');
 const page=releasePage(a,r,url);
 if(catalogCards(home).length!==total||!artist.includes(url)||!sitemap.includes(base+url))throw Error('Consistency check failed');
 write(url.slice(1)+'index.html',page);write(artistPath,artist);write('index.html',home);write('sitemap.xml',sitemap);console.log('Added '+url);return true;
}
async function main(){
 const cfg=JSON.parse(read('automation/artists.json'));let failed=0,added=0;
 const seeds=exists('automation/verified-releases.json')?JSON.parse(read('automation/verified-releases.json')):[];
 for(const a of cfg.artists){
  if(!/^[a-z0-9-]+$/.test(a.slug))throw Error('Invalid artist slug');
  let found=[];
  try{found=await discover(a);}catch(e){console.error(a.name+': '+e.message);failed++;}
  for(const r of [...seeds.filter(s=>s.artist===a.slug),...found].sort((x,y)=>x.date.localeCompare(y.date))){
   if(!validDate(r.date+'T00:00:00Z'))continue;
   try{if(syncOne(a,r))added++;}catch(e){console.error(a.name+' / '+r.title+': '+e.message);failed++;}
  }
 }
 console.log(JSON.stringify({added,failed}));if(failed)process.exitCode=2;
}
if(process.argv.includes('--self-test')){
 assert.equal(norm('Example - Single'),'example');assert.equal(slug('Steel Against the Swell'),'steel-against-the-swell');assert.equal(label('℗ 2026 KLARRUX Records'),true);assert.equal(link('https://evil.example/',['music.apple.com']),null);assert.equal(approved({wrapperType:'collection',artistId:2,artistName:'Test',copyright:'Other',releaseDate:'2020-01-01',collectionId:1,collectionViewUrl:'https://music.apple.com'}, {name:'Test'},2),false);console.log('Self-test passed');
}else if(process.env.KLARRUX_APPROVED_TEMPLATE !== '1'){console.log('Publication paused: approved template and full metadata required.');}else await main();
