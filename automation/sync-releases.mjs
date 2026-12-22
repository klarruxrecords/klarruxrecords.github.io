import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';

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
 return rows.filter(r=>approved(r,a,anchor.artistId)).map(r=>({artist:a.slug,title:r.collectionName.replace(/\s*[-–—]\s*(Single|EP)$/i,''),date:r.releaseDate.slice(0,10),kind:/\s[-–—]\sEP$/i.test(r.collectionName)?'EP':r.trackCount===1?'Single':'Album',appleId:r.collectionId,artwork:r.artworkUrl100,links:{'Apple Music':link(r.collectionViewUrl,['music.apple.com','itunes.apple.com'])}})).filter(r=>r.links['Apple Music']);
}

const sources={adrianvoiden:'moving-through-the-darkness',phonkdistance:'i-kept-my-name',absentum:'blue-hour-penthouse',devilsneedle:'burning-through-the-nights',neprodan:'eto-znak'};
const categories=['','listen/','buy/','follow/','support/'];
const services={'Spotify':['open.spotify.com'],'YouTube Music':['music.youtube.com','www.youtube.com','youtube.com'],'Amazon Music':['music.amazon.com','music.amazon.com.au','music.amazon.co.jp','music.amazon.co.uk','music.amazon.de'],'Apple Music':['music.apple.com','itunes.apple.com'],'Pandora':['www.pandora.com','pandora.com'],'Audiomack':['audiomack.com','www.audiomack.com'],'iHeartRadio':['www.iheart.com','iheart.com']};
const unescape=s=>String(s).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const same=(a,b)=>norm(unescape(a))===norm(unescape(b));
const relative=u=>u.slice(1)+'index.html';
function urlFor(service,u){
 let v=link(unescape(u),services[service]||[]);if(!v)return null;
 const z=new URL(v);
 if(service==='Spotify'&&!/^\/(track|album)\/[A-Za-z0-9]{22}\/?$/.test(z.pathname))return null;
 if(service==='YouTube Music'){
  if(z.pathname==='/watch'&&/^[\w-]{11}$/.test(z.searchParams.get('v')||''))return 'https://music.youtube.com/watch?v='+z.searchParams.get('v');
  if(z.hostname==='music.youtube.com'&&z.pathname==='/playlist'&&/^OLAK5uy_[\w-]+$/.test(z.searchParams.get('list')||''))return v;
  return null;
 }
 if(service==='Amazon Music'&&!/^\/(tracks|albums)\/[A-Z0-9]+/.test(z.pathname))return null;
 if(service==='Apple Music'&&!/\/album\/.+\/\d+\/?$/.test(z.pathname))return null;
 if(service==='iHeartRadio'&&!/\/songs\//.test(z.pathname))return null;
 if(service==='Pandora'&&!/\/(track|album)\//.test(z.pathname)&&!z.pathname.includes('/TR:')&&!z.pathname.includes('/AL:'))return null;
 if(service==='Audiomack'&&!/\/(song|album)\//.test(z.pathname))return null;
 return v;
}
function cards(s){return [...s.matchAll(/<a class="feature catalog-card" href="([^"]+)"[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>[\s\S]*?<\/a>/g)].map(m=>({url:m[1],title:unescape(m[2]),html:m[0]}));}
function once(s,re,replacement){let n=0;const o=s.replace(re,(...m)=>{n++;return typeof replacement==='function'?replacement(...m):replacement;});if(n!==1)throw Error('Template mismatch: '+re);return o;}
function replaceLiteral(s,a,b){return s.split(a).join(b);}
function hrefs(s){return [...s.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m=>unescape(m[1]));}
function meta(s,key){for(const m of s.matchAll(/<meta\b[^>]*>/gi)){const tag=m[0];if(new RegExp('(?:property|name)=["\\x27]'+key+'["\\x27]','i').test(tag)){return unescape(tag.match(/content=["']([^"']+)["']/i)?.[1]||'');}}return '';}
async function page(u){const r=await fetch(u,{signal:AbortSignal.timeout(18000),headers:{'User-Agent':'KLARRUX-ReleaseSync/2.0'}});if(!r.ok)throw Error('HTTP '+r.status);return {html:await r.text(),url:r.url};}
function linkMap(s){const out={};for(const u of hrefs(s))for(const service of Object.keys(services)){const v=urlFor(service,u);if(v&&!out[service])out[service]=v;}return out;}
async function enrich(a,r,known){
 let links={};const existing=known&&exists(relative(known.url+'listen/'))?read(relative(known.url+'listen/')):'';
 // Preserve verified release URLs already in the approved site, but never take artist or search URLs.
 Object.assign(links,linkMap(existing));
 for(const [service,u] of Object.entries(r.links||{})){const v=urlFor(service,u);if(v)links[service]=v;}
 // Only approved release-specific URLs or the verified storefront result may activate a button.
 let artwork=r.artwork;
 if(links['Amazon Music']&&!artwork){try{
  const p=await page(links['Amazon Music']);
  const title=meta(p.html,'og:title')+' '+meta(p.html,'og:description');
  if(norm(title).includes(norm(r.title))&&norm(title).includes(norm(a.name)))artwork=meta(p.html,'og:image');
 }catch(e){console.log('Amazon art not resolved: '+e.message);}}
 return {...r,links,artwork};
}
async function coverBytes(u){
 if(!u)throw Error('Official cover missing');
 const z=new URL(u);
 if(z.protocol!=='https:'||!(/(^|\.)mzstatic\.com$/.test(z.hostname)||/(^|\.)media-amazon\.com$/.test(z.hostname)||/(^|\.)ssl-images-amazon\.com$/.test(z.hostname)||/(^|\.)distrokid\.com$/.test(z.hostname)||/(^|\.)cloudfront\.net$/.test(z.hostname)))throw Error('Unapproved cover host');
 const original=z.href;const enlarged=original.replace(/\/100x100bb\.(jpg|png)(?:\?.*)?$/,'/800x800bb.$1');
 const response=await fetch(enlarged,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Cover HTTP '+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.length<4000||bytes.length>10000000)throw Error('Unexpected cover size');
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const webp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
 if(!jpg&&!png&&!webp)throw Error('Not an image');
 return {bytes,ext:jpg?'jpg':png?'png':'webp'};
}
function urlForAnyPlatform(u){return Object.keys(services).some(service=>urlFor(service,u));}
function tuneLinks(html,a,r){
 let count=0;
 const result=html.replace(/<a class="platform(?: [^"]*)?"[^>]*>[\s\S]*?<\/a>/g,block=>{
  const service=Object.keys(services).find(s=>block.includes('<span>'+s+'</span>'));
  if(!service)return block;
  count++;
  const direct=r.links[service];
  if(!direct){
   // Keep icon and established layout; unavailable destinations are non-clickable.
   return block.replace(/^<a\b[^>]*>/,'<div class="platform" aria-disabled="true">').replace(/<\/a>$/,'</div>').replace(/<small class="service-mode"[^>]*>[\s\S]*?<\/small>/g,'').replace('<span class="arrow"','<small class="service-mode">Not available yet</small><span class="arrow"');
  }
  return block.replace(/href="[^"]+"/,'href="'+esc(direct)+'"').replace(/\bservice-search\b/g,'').replace(/<small class="service-mode"[^>]*>[\s\S]*?<\/small>/g,'').replace(/\saria-label="[^"]*"/,' aria-label="'+esc('Listen to '+a.name+' '+r.title+' on '+service)+'"');
 });
 if(count<4)throw Error('Listen template incomplete');
 const allowed=new Set(Object.values(r.links));
 for(const u of hrefs(result)){
  if(urlForAnyPlatform(u)&&!allowed.has(u))throw Error('Unverified platform link in new LISTEN page');
 }
 return result;
}
function clonePages(a,r,url,cover){
 const source=sources[a.slug];if(!source)throw Error('Approved template unavailable');
 const template='/'+a.slug+'/'+source+'/';
 const known=cards(read('index.html')).find(c=>c.url===template);
 if(!known)throw Error('Approved release not in catalog');
 const oldTitle=known.title,oldCover=known.html.match(/<img[^>]*src="([^"]+)"/)?.[1];
 if(!oldCover||oldCover.includes('placeholder'))throw Error('Approved cover reference missing');
 const part=url.split('/')[2], qrOld='/assets/qr/'+a.slug+'-'+source+'.svg',qrNew='/assets/qr/'+a.slug+'-'+part+'.svg';
 const output={};
 for(const cat of categories){
  let h=read(relative(template+cat));
  if(!h.includes('category-nav')||!h.includes('release-share-tools'))throw Error('Template is not approved');
  h=replaceLiteral(h,encodeURIComponent(oldTitle),encodeURIComponent(r.title));
  h=replaceLiteral(h,esc(oldTitle),esc(r.title));
  h=replaceLiteral(h,oldTitle,esc(r.title));
  h=replaceLiteral(h,template,url);
  h=replaceLiteral(h,oldCover,cover);
  h=replaceLiteral(h,qrOld,qrNew);
  h=replaceLiteral(h,'data-share="'+source+'"','data-share="'+part+'"');
  if(!cat){
   h=h.replace(/(<p class="intro">)[\s\S]*?(<\/p>)/,'$1Available on your music platform.$2');
   h=h.replace(/OFFICIAL RELEASE \/ SINGLE/i,'OFFICIAL RELEASE / '+r.kind.toUpperCase());
  }
  if(cat==='listen/')h=tuneLinks(h,a,r);
  if(!cat)h=h.replace(/"sameAs":\[[^\]]*\]/g,'"sameAs":[]');
  if(cat==='buy/'){
   const apple=r.links['Apple Music'];
   const replacement=apple?'<a class="link-pending" href="'+esc(apple+(apple.includes('?')?'&':'?')+'app=itunes')+'" target="_blank" rel="noopener noreferrer"><strong>iTunes</strong><small>View purchase option ↗</small></a>':'<div class="link-pending"><strong>iTunes</strong><small>Link pending</small></div>';
   h=h.replace(/<a class="link-pending"[^>]*href="https:\/\/music\.apple\.com[^"]*"[^>]*>[\s\S]*?<strong>iTunes<\/strong>[\s\S]*?<\/a>/g,replacement);
  }
  if(h.includes(template)||h.includes(oldCover)||h.includes('auto-release-placeholder'))throw Error('Stale template data');
  output[relative(url+cat)]=h;
 }
 return {output,qrNew};
}
async function apply(a,r){
 let home=read('index.html'),all=cards(home);
 const known=all.find(c=>c.url.startsWith('/'+a.slug+'/')&&same(c.title,r.title));
 const existing=known&&exists(relative(known.url))?read(relative(known.url)):'';
 const broken=known&&(!existing.includes('class="release-page"')||known.html.includes('auto-release-placeholder')||categories.some(c=>!exists(relative(known.url+c))));
 if(known&&!broken){
  const listenPath=relative(known.url+'listen/');let listen=read(listenPath);const h=await enrich(a,r,known);let edits=0;
  for(const [service,u] of Object.entries(h.links)){
   if(!urlFor(service,u))continue;
   listen=listen.replace(/<(a|div) class="platform(?: [^"]*)?"[^>]*>[\s\S]*?<\/\1>/g,b=>{
    if(!b.includes('<span>'+service+'</span>')||(!b.includes('service-search')&&!b.includes('aria-disabled')))return b;
    edits++;if(b.startsWith('<div'))b=b.replace(/^<div\b[^>]*>/,'<a class="platform" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">').replace(/<\/div>$/,'</a>');return b.replace(/href="[^"]+"/,'href="'+esc(u)+'"').replace(/\bservice-search\b/g,'').replace(/<small class="service-mode"[^>]*>[\s\S]*?<\/small>/g,'').replace(/Search for /g,'Listen to ');
   });
  }
  if(edits)write(listenPath,listen);return edits>0;
 }
 r=await enrich(a,r,known);
 if(!known){
  if(!canPublish(r))throw Error('Waiting for verified release identity');
  // Prefer the direct track on a single, but keep its verified album URL
  // when a track lookup is unavailable or does not return a unique exact match.
  if(r.kind==='Single'&&appleMatches(r.appleId,r.links['Apple Music']))try{
   const tracks=(await itunes('lookup',{id:String(r.appleId),entity:'song'})).filter(x=>
    x.wrapperType==='track'&&x.collectionId===r.appleId&&same(x.artistName,a.name)&&same(x.trackName,r.title));
   if(tracks.length===1){
    const direct=urlFor('Apple Music',tracks[0].trackViewUrl);
    if(direct&&appleMatches(r.appleId,direct)&&new URL(direct).searchParams.get('i')===String(tracks[0].trackId))r.links['Apple Music']=direct;
   }
  }catch(e){console.log('Using verified Apple Music release for '+r.title+': '+e.message);}
 }
 if(!Object.keys(r.links).length)throw Error('No confirmed release link');
 const art=await coverBytes(r.artwork);
 const part=known?known.url.split('/')[2]:slug(r.title)||('release-'+r.appleId);
 if(!/^[a-z0-9-]+$/.test(part))throw Error('Invalid release slug');
 const url=known?known.url:'/'+a.slug+'/'+part+'/';
 if(!known&&exists(relative(url)))throw Error('Existing page collision');
 const cover='/assets/covers/'+a.slug+'-'+part+'.'+art.ext;
 const {output,qrNew}=clonePages(a,r,url,cover);
 const qr=await QRCode.toString(base+url,{type:'svg',errorCorrectionLevel:'M',margin:4});
 let artist=read(a.slug+'/index.html'),sitemap=read('sitemap.xml');
 const source=sources[a.slug],template='/'+a.slug+'/'+source+'/',refCard=all.find(c=>c.url===template);
 const oldCover=refCard.html.match(/<img[^>]*src="([^"]+)"/)[1],oldTitle=refCard.title;
 const newCard=replaceLiteral(replaceLiteral(replaceLiteral(refCard.html,template,url),esc(oldTitle),esc(r.title)),oldCover,cover);
 const articles=[...artist.matchAll(/<article class="card">[\s\S]*?<\/article>/g)].map(m=>m[0]);
 const sample=articles.find(b=>b.includes('href="'+source+'/"')||b.includes('href="'+template+'"'));
 if(!sample)throw Error('Artist card template missing');
 let newArticle=replaceLiteral(replaceLiteral(replaceLiteral(replaceLiteral(sample,template,url),'href="'+source+'/"','href="'+url+'"'),esc(oldTitle),esc(r.title)),oldCover,cover).replace(/Single ·/g,r.kind+' ·');
 if(known){
  home=home.replace(known.html,newCard);
  const matches=articles.filter(b=>b.includes('href="'+url+'"')||b.includes('href="'+part+'/"'));
  if(matches.length!==1)throw Error('Expected one existing artist card');artist=artist.replace(matches[0],newArticle);
 }else{
  home=once(home,/<div class="release-grid catalog-grid" id="catalog-grid">/,m=>m+newCard);
  const count=all.length+1,artistCount=all.filter(c=>c.url.startsWith('/'+a.slug+'/')).length+1;
  home=once(home,/<span><strong>\d+<\/strong> releases<\/span>/,'<span><strong>'+count+'</strong> releases</span>');
  home=once(home,/<h2 id="catalog-title">Full music catalog<\/h2><span class="tag">\d+ releases<\/span>/,'<h2 id="catalog-title">Full music catalog</h2><span class="tag">'+count+' releases</span>');
  home=once(home,new RegExp('(<a class="card live" href="'+a.slug+'/">[\\s\\S]*?<p>[^<]*? / )\\d+ (?:singles?|releases)(</p>)'),(_,x,y)=>x+artistCount+' releases'+y);
  artist=once(artist,/(<h2 id="releases-title">Discography<\/h2><span>)\d+ RELEASES?(<\/span><\/div><div class="grid">)/,(_,x,y)=>x+String(artistCount).padStart(2,'0')+' RELEASES'+y+newArticle);
  sitemap=once(sitemap,/<\/urlset>/,'  <url><loc>'+base+url+'</loc></url>\n</urlset>');
 }
 if(!home.includes(url)||!artist.includes(url)||!sitemap.includes(base+url)||Object.keys(output).length!==5)throw Error('Catalog consistency failure');
 // All source, design, and link checks complete before writing.
 fs.writeFileSync(path.join(root,cover.slice(1)),art.bytes);
 write(qrNew.slice(1),qr);for(const [p,h] of Object.entries(output))write(p,h);
 write('index.html',home);write(a.slug+'/index.html',artist);write('sitemap.xml',sitemap);
 console.log((known?'Repaired ':'Added ')+url);return true;
}
const core=['Spotify','YouTube Music','Apple Music','Amazon Music'];
function appleMatches(id,u){
 const apple=urlFor('Apple Music',u);
 return !!(Number.isSafeInteger(id)&&id>0&&apple&&new URL(apple).pathname.replace(/\/$/,'').endsWith('/'+id));
}
function canPublish(r){
 return appleMatches(r.appleId,r.links['Apple Music'])||core.every(s=>urlFor(s,r.links[s]));
}
// Only named, pre-cut release clips are eligible. No master URL is used.

function officialPreview(links){
 const apple=urlFor('Apple Music',links['Apple Music']);
 if(apple){
  const url=new URL(apple);
  if(url.hostname==='music.apple.com'&&/^\/[a-z]{2}\/album\/[^/]+\/\d+\/?$/.test(url.pathname)){
   const embed=new URL('https://embed.music.apple.com'+url.pathname);
   const id=url.searchParams.get('i');
   if(id&&/^\d+$/.test(id))embed.searchParams.set('i',id);
   return {kind:'embed',provider:'Apple Music',src:embed.href,height:embed.searchParams.has('i')?175:450};
  }
 }
 const spotify=urlFor('Spotify',links.Spotify);
 if(spotify){
  const url=new URL(spotify);
  return {kind:'embed',provider:'Spotify',src:'https://open.spotify.com/embed'+url.pathname.replace(/\/$/,''),height:url.pathname.startsWith('/track/')?152:352};
 }
 return null;
}

function buildPreviews(){
 const catalog={},artists=JSON.parse(read('automation/artists.json')).artists;
 const inject=(p,withPreview=true)=>{
  const html=read(p);
  let updated=html;
  if(withPreview&&!updated.includes('src="/assets/preview.js"'))updated=updated.replace('</body>','<script defer src="/assets/preview.js"></script></body>');
  if(!updated.includes('src="/assets/analytics.js"'))updated=updated.replace('</body>','<script defer src="/assets/analytics.js"></script></body>');
  if(updated!==html)write(p,updated);
 };
 inject('index.html');
 for(const {url,title} of cards(read('index.html'))){
  const [,artist,track]=url.split('/');
  if(!/^[a-z0-9-]+$/.test(artist)||!/^[a-z0-9-]+$/.test(track))continue;
  const key='preview-'+artist+'--'+track, wav='assets/'+key+'.wav', encoded='automation/'+key+'.mp3.b64';
  const enabled=!exists('assets/'+key+'.off');
  const release=relative(url),listen=relative(url+'listen/');
  if(!exists(release)||!exists(listen))continue;
  inject(artist+'/index.html');inject(release);inject(listen);
  for(const category of ['buy/','follow/','support/']){const p=relative(url+category);if(exists(p))inject(p,false);}
  if(!enabled)continue;
  const map=linkMap(read(listen)),links={};
  for(const service of core)if(map[service])links[service]=map[service];
  if(!Object.keys(links).length)continue;
  const item={artist:artists.find(a=>a.slug===artist)?.name||artist,title,links};
  let file,seconds;
  if(exists(wav)){
   const clip=fs.readFileSync(wav);
   if(clip.length>=44&&clip.length<=24000000&&clip.toString('ascii',0,4)==='RIFF'&&clip.toString('ascii',8,16)==='WAVEfmt '&&clip.readUInt16LE(20)===1&&clip.readUInt32LE(24)===44100&&clip.readUInt16LE(34)===16&&[1,2].includes(clip.readUInt16LE(22))&&clip.readUInt32LE(40)===clip.length-44){
    seconds=(clip.length-44)/(88200*clip.readUInt16LE(22));
    if(seconds>0&&seconds<=30.1)file=wav;else console.warn('Clip exceeds 30 seconds: '+wav);
   }else console.warn('Invalid clip '+wav);
  }else if(exists(encoded)&&key==='preview-phonkdistance--steep-turn'){
   file='assets/'+key+'.mp3';seconds=30;
   fs.writeFileSync(file,Buffer.from(read(encoded),'base64'));
  }
  if(file)catalog[url]={...item,kind:'local',seconds,src:'/'+file+'?v='+Math.floor(fs.statSync(file).mtimeMs)};
  else{
   const embed=officialPreview(links);
   if(embed)catalog[url]={...item,...embed};
   else console.warn('No approved preview provider for '+url);
  }
 }
 write('assets/preview-index.json',JSON.stringify(catalog));
 console.log('Active previews: '+Object.keys(catalog).length+' ('+Object.values(catalog).filter(x=>x.kind==='local').length+' local, '+Object.values(catalog).filter(x=>x.kind==='embed').length+' official embeds)');
}


function syncCatalogIndex(dates=new Map(),dryRun=false){
 const catalog=JSON.parse(read('catalog.json'));
 const artists=new Map(catalog.artists.map(a=>[a.slug,a]));
 const seen=new Set();
 const keys={'Spotify':'spotify','YouTube Music':'youtubeMusic','Apple Music':'appleMusic','Amazon Music':'amazonMusic','Pandora':'pandora','Audiomack':'audiomack','iHeartRadio':'iheartRadio'};
 const allListenKeys=['spotify','youtubeMusic','appleMusic','amazonMusic','qobuz','pandora','audiomack','iheartRadio','deezer','anghami','boomplay','jiosaavn','qqMusic','netease'];
 const out=new Map(catalog.artists.map(a=>[a.slug,[]]));
 for(const {url,title,html} of cards(read('index.html'))){
  const match=/^\/([a-z0-9-]+)\/([a-z0-9-]+)\/$/.exec(url);
  if(!match||seen.has(url)||!artists.has(match[1]))throw Error('Invalid or duplicate catalog card '+url);
  seen.add(url);
  const [,artistSlug,releaseSlug]=match, artist=artists.get(artistSlug);
  const prev=artist.releases.find(r=>r.slug===releaseSlug);
  const cover=html.match(/<img[^>]*src="([^"]+)"/)?.[1];
  const rp=relative(url),lp=relative(url+'listen/');
  if(!cover?.startsWith('/assets/covers/')||!exists(cover.slice(1))||!exists(rp)||!exists(lp))throw Error('Incomplete published release '+url);
  const direct=linkMap(read(lp));
  if(!Object.keys(direct).length)throw Error('No direct release destination '+url);
  const listen={...Object.fromEntries(allListenKeys.map(k=>[k,null])),...prev?.links?.listen};
  for(const [label,key] of Object.entries(keys))listen[key]=direct[label]||null;
  const old=prev?.links||{};
  out.get(artistSlug).push({...prev,slug:releaseSlug,title,cover,explicit:prev?.explicit??html.includes(' · Explicit'),
   date:dates.get(artistSlug+'|'+norm(title))||prev?.date||null,
   links:{...old,listen,buy:old.buy||{payhip:null,itunes:null,qobuz:null},follow:{...(artist.links?.follow||{}),...(old.follow||{})},support:old.support||{kofi:null,buyMeACoffee:null}},
   preview:prev?.preview??null});
 }
 for(const artist of catalog.artists){
  for(const old of artist.releases)if(!seen.has('/'+artist.slug+'/'+old.slug+'/'))throw Error('Refusing to drop catalog release '+artist.slug+'/'+old.slug);
  artist.releases=out.get(artist.slug);
 }
 if(!dryRun)write('catalog.json',JSON.stringify(catalog,null,2)+'\n');
 console.log('Machine catalog '+(dryRun?'validated':'synchronized')+': '+seen.size+' releases');
 return seen.size;
}

function reconcile(dates=new Map()){
 const owners=new Map(), rows=[], changes=new Map();
 for(const {url,title} of cards(read('index.html'))){
  const lp=relative(url+'listen/'), rp=relative(url);
  let html=read(lp).replace(/<a class="platform" href="[^"]+"[^>]*>(?=<a class="platform")/g,'<div class="platforms">');
  if(url==='/phonkdistance/dark-side/' && same(title,'Dark Side')){
   html=html.replace(/<div class="platform" aria-disabled="true">((?:(?!<\/div>)[\s\S])*?<span>Amazon Music<\/span>)<small[^>]*>[^<]*<\/small>([^]*?)<\/div>/,
    '<a class="platform amazon-platform" href="https://music.amazon.com/tracks/B0HV7GLCR2" target="_blank" rel="noopener noreferrer">$1$2</a>');
  }
  const links=linkMap(html), direct=Object.values(links);
  if(!direct.length)throw Error('No direct destination '+url);
  for(const u of direct){
   if(owners.has(u)&&owners.get(u)!==url)throw Error('Repeated destination '+url+' and '+owners.get(u));
   owners.set(u,url);
  }
  const metaHtml=read(rp).replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,(_,start,raw,end)=>{
   const data=JSON.parse(raw);
   if(!['MusicRecording','MusicAlbum'].includes(data['@type']))return _;
   assert.ok(same(data.name,title)&&data.url===base+url,'Metadata mismatch '+url);
   data.sameAs=direct;
   return start+JSON.stringify(data).replace(/</g,'\\u003c')+end;
  });
  changes.set(lp,html);changes.set(rp,metaHtml);
  const sp=relative(url+'support/');
  const bp=relative(url+'buy/');
  let buyHtml=read(bp);
  const apple=links['Apple Music'];
  if(apple&&!linkMap(buyHtml)['Apple Music']){
   const store=new URL(apple);store.searchParams.set('app','itunes');
   buyHtml=buyHtml.replace(/<div class="link-pending"><strong>iTunes<\/strong><small>[^<]*<\/small><\/div>/,
    '<a class="link-pending" href="'+esc(store.href)+'" target="_blank" rel="noopener noreferrer"><strong>iTunes</strong><small>Check availability ↗</small></a>');
   changes.set(bp,buyHtml);
  }
  const buy=linkMap(buyHtml)['Apple Music'];
  const action=buy?'<a class="link-pending" href="'+url+'buy/"><strong>Buy this release</strong><small>Check iTunes availability ↗</small></a>':'';
  const support=read(sp).replace(/<a class="link-pending" href="[^"]+"><strong>Buy this release<\/strong><small>Check iTunes availability ↗<\/small><\/a>/g,'');
  const listenAction='<a class="link-pending" href="'+url+'listen/"><strong>Listen and save</strong><small>Choose a music service ↗</small></a>';
  changes.set(sp,support.includes(listenAction)?support.replace(listenAction,action+listenAction):support.replace('<div class="link-pending"><strong>Ko-fi</strong><small>Not available yet</small></div><div class="link-pending"><strong>Buy Me a Coffee</strong><small>Not available yet</small></div>',action+'<a class="link-pending" href="'+url+'listen/"><strong>Listen and save</strong><small>Choose a music service ↗</small></a>'));
  rows.push(url+' | '+direct.length+' | '+(core.filter(s=>!links[s]).join(', ')||'—'));
 }
 assert.ok(rows.length,'Empty catalog');
 for(const [p,h] of changes)write(p,h);
 buildPreviews();
 syncCatalogIndex(dates);
 const report='## Catalog coverage\n\nRelease | Direct links | Missing primary services\n---|---:|---\n'+rows.join('\n')+'\n';
 console.log(report);
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
}

async function main(){
 reconcile();
 const cfg=JSON.parse(read('automation/artists.json'));const seeds=JSON.parse(read('automation/verified-releases.json'));let added=0,pending=0;const dates=new Map(seeds.filter(s=>validDate(s.date+'T00:00:00Z')).map(s=>[s.artist+'|'+norm(s.title),s.date]));
 for(const a of cfg.artists){
  if(!sources[a.slug])continue;
  let found=[];try{found=await discover(a);}catch(e){console.log('Source unavailable '+a.name+': '+e.message);pending++;}
  const listed=cards(read('index.html')).filter(x=>x.url.startsWith('/'+a.slug+'/')&&x.html.includes('auto-release-placeholder'));
  for(const item of listed){
   if(found.some(r=>same(r.title,item.title)&&r.artwork))continue;
   try{
    const matches=(await itunes('search',{term:a.name+' '+item.title,entity:'album',limit:'50'})).filter(r=>r.wrapperType==='collection'&&same(r.artistName,a.name)&&same(r.collectionName,item.title)&&label(r.copyright)&&validDate(r.releaseDate)&&r.artworkUrl100);
    if(matches.length===1){const r=matches[0];found.push({artist:a.slug,title:item.title,date:r.releaseDate.slice(0,10),kind:r.trackCount===1?'Single':'Album',appleId:r.collectionId,artwork:r.artworkUrl100,links:{'Apple Music':r.collectionViewUrl}});}
   }catch(e){console.log('Exact title lookup failed '+item.title+': '+e.message);}
  }
  const merged=new Map();
  for(const r of [...seeds.filter(x=>x.artist===a.slug),...found]){
   const key=norm(r.title),prev=merged.get(key)||{};merged.set(key,{...prev,...r,links:{...prev.links,...r.links}});
  }
  for(const r of merged.values()){
   if(!validDate(r.date+'T00:00:00Z'))continue;
   try{if(await apply(a,r))added++;dates.set(a.slug+'|'+norm(r.title),r.date);}catch(e){console.log('Pending '+a.name+' / '+r.title+': '+e.message);pending++;}
  }
 }
 reconcile(dates);
 console.log(JSON.stringify({updated:added,pending}));
 if(pending)process.exitCode=2;
}
if(process.argv.includes('--self-test')){
 assert.equal(norm('Example - Single'),'example');
 assert.equal(urlFor('Spotify','https://open.spotify.com/search/Example'),null);
 assert.equal(urlFor('YouTube Music','https://music.youtube.com/@example'),null);
 assert.equal(urlFor('Spotify','https://open.spotify.com/track/0NwiCCvn1zXhV2CkokdrV8'),'https://open.spotify.com/track/0NwiCCvn1zXhV2CkokdrV8');
 for(const [a,s] of Object.entries(sources))for(const c of categories)assert.ok(read(a+'/'+s+'/'+c+'index.html').includes('category-nav'));
 assert.ok((await QRCode.toString(base,{type:'svg'})).includes('<svg'));
 assert.ok(syncCatalogIndex(new Map(),true)>0);
 assert.deepEqual(officialPreview({'Apple Music':'https://music.apple.com/us/album/test/123?i=456&uo=4'}),{kind:'embed',provider:'Apple Music',src:'https://embed.music.apple.com/us/album/test/123?i=456',height:175});
 assert.equal(officialPreview({'Apple Music':'https://music.apple.com/us/artist/test/123'}),null);
 assert.equal(officialPreview({'Spotify':'https://open.spotify.com/album/5gTzGVtPxlrw2OsRb3GFdo'}).src,'https://open.spotify.com/embed/album/5gTzGVtPxlrw2OsRb3GFdo');
 assert.equal(officialPreview({'Spotify':'https://evil.example/embed/album/5gTzGVtPxlrw2OsRb3GFdo'}),null);
 console.log('Approved template, catalog and link safety tests passed');
 assert.equal(canPublish({appleId:123,links:{'Apple Music':'https://music.apple.com/us/album/test/124'}}),false);
 assert.equal(canPublish({appleId:123,links:{'Apple Music':'https://music.apple.com/us/album/test/123'}}),true);
}else if(process.argv.includes('--repair-only'))reconcile();
else await main();
