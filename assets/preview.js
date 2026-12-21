(async()=>{
 const list=await fetch('/assets/preview-index.json',{cache:'no-cache'}).then(r=>r.json()).catch(()=>null);
 if(!list)return;
 const style=document.createElement('style');
 style.textContent=`
 .kr-play,.kr-box button,.kr-box a.kr-link{font:600 14px/1.3 system-ui;letter-spacing:0;text-transform:none;display:inline-flex;justify-content:center;align-items:center;padding:12px 17px;border-radius:30px;border:1px solid #ffffff38;cursor:pointer;text-decoration:none;background:#232933;color:white;min-height:44px;box-sizing:border-box}
 .kr-box{font:15px/1.5 system-ui;color:#f6f7fb;background:linear-gradient(130deg,#1a222c,#0e1218);border:1px solid #ffffff25;padding:clamp(15px,3vw,26px);border-radius:19px;margin:20px 0;text-align:left;box-sizing:border-box;min-width:0}
 .kr-box .kr-toggle,.kr-play{background:#b4f4d1;color:#0c221b}
 .kr-row{display:flex;align-items:center;gap:12px;margin:13px 0;flex-wrap:wrap}
 .kr-row input{accent-color:#aff0ce;min-width:62px;flex:1;cursor:pointer}
 .kr-row output{font:13px monospace;color:#c3cad5}
 .kr-box strong{font:650 18px system-ui;color:#fff;display:block}
 .kr-box small{font:600 11px system-ui;color:#b4f4d1;letter-spacing:2px}
 .kr-box .kr-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
 .kr-box.kr-end .kr-links a.kr-link,.kr-box a.kr-link:hover{background:#b4f4d1;color:#0c221b}
 .kr-box .kr-prompt{font:600 15px system-ui;color:#e2e7ed}
 .kr-box.kr-end .kr-prompt{color:#b4f4d1}
 .kr-play{margin:8px 14px 16px;align-self:flex-start}
 dialog.kr-dialog{width:min(560px,94vw);border:none;padding:0;background:transparent;margin:auto;max-height:92dvh}
 dialog.kr-dialog::backdrop{background:#03060bd9}
 .kr-box .kr-close{float:right;padding:8px 14px}
 .kr-box iframe{width:100%;border:0;border-radius:12px;display:block;margin:14px 0}
 .kr-box .kr-provider{color:#c3cad5;font-size:13px;margin:10px 0}
 .kr-box button:focus-visible,.kr-play:focus-visible,.kr-box a:focus-visible{outline:3px solid white;outline-offset:3px}
 @media(max-width:500px){.kr-row input{order:3;flex-basis:100%}.kr-row output{margin-left:auto}}
 `;document.head.append(style);
 let current,activeEmbed;
 function stopEmbed(){if(activeEmbed){activeEmbed.stop();activeEmbed=null;}}
 function reportPreview(item,provider){
  window.dispatchEvent(new CustomEvent('klarrux:preview-open',{detail:{path:item.releasePath,provider}}));
 }
 function addLinks(box,item,onClick){
  for(const [name,url] of Object.entries(item.links||{})){
   const a=document.createElement('a');a.className='kr-link';a.href=url;a.dataset.releasePath=item.releasePath||'';a.textContent=name+' ↗';a.target='_blank';a.rel='noopener noreferrer';a.onclick=onClick;box.querySelector('.kr-links').append(a);
  }
 }
 function mountModal(box,modal,onClose){
  const close=document.createElement('button');close.textContent='×';close.className='kr-close';close.setAttribute('aria-label','Close preview');close.onclick=()=>modal.close();box.prepend(close);
  modal.onclose=()=>{onClose();modal.remove()};modal.append(box);document.body.append(modal);modal.showModal();
 }
 function embedPlayer(item,modal){
  const box=document.createElement('section');box.className='kr-box';
  box.innerHTML='<small>OFFICIAL PREVIEW</small><strong></strong><p class="kr-provider"></p><button type="button" class="kr-toggle">▶ Open preview player</button><div class="kr-frame"></div><div class="kr-prompt">Listen to the full release</div><div class="kr-links"></div>';
  box.querySelector('strong').textContent=item.artist+' · '+item.title;
  box.querySelector('.kr-provider').textContent='Powered by '+item.provider+'. Playback and preview duration depend on the service and your account.';
  const button=box.querySelector('.kr-toggle'),target=box.querySelector('.kr-frame');
  let frame;
  function stop(){
   if(frame){frame.remove();frame=null;}
   button.textContent='▶ Open preview player';
  }
  const session={stop};
  function open(){
   if(frame){stop();if(activeEmbed===session)activeEmbed=null;return;}
   if(current)current.pause();stopEmbed();
   const u=new URL(item.src);
   if(!((item.provider==='Apple Music'&&u.origin==='https://embed.music.apple.com')||(item.provider==='Spotify'&&u.origin==='https://open.spotify.com'&&u.pathname.startsWith('/embed/'))))return;
   frame=document.createElement('iframe');frame.title=item.provider+' preview: '+item.title;frame.src=u.href;frame.height=String(item.height||352);frame.allow='autoplay; encrypted-media; fullscreen; clipboard-write';frame.referrerPolicy='strict-origin-when-cross-origin';
   if(item.provider==='Apple Music')frame.setAttribute('sandbox','allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation');
   target.append(frame);activeEmbed=session;button.textContent='Close preview player';reportPreview(item,item.provider==='Apple Music'?'apple_music':'spotify');
  }
  button.onclick=open;
  addLinks(box,item,()=>{stop();if(activeEmbed===session)activeEmbed=null;});
  if(modal){mountModal(box,modal,()=>{stop();if(activeEmbed===session)activeEmbed=null;});open();}
  return box;
 }
 function player(item,modal){
  if(item.kind==='embed')return embedPlayer(item,modal);
  const box=document.createElement('section');box.className='kr-box';
  box.innerHTML='<small>TRACK PREVIEW</small><strong></strong><div class="kr-row"><button type="button" class="kr-toggle">▶ Preview</button><input type="range" min="0" max="1" step="0.01" value="0" aria-label="Preview position"><output></output></div><div class="kr-prompt" aria-live="polite">Listen to the full track</div><div class="kr-links"></div>';
  box.querySelector('strong').textContent=item.artist+' · '+item.title;
  const audio=new Audio(),toggle=box.querySelector('.kr-toggle'),seek=box.querySelector('input'),time=box.querySelector('output'),prompt=box.querySelector('.kr-prompt');
  const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  audio.preload='none';audio.src=item.src;
  time.textContent='0:00 / '+fmt(Math.ceil(item.seconds));
  for(const [name,url] of Object.entries(item.links)){
   const a=document.createElement('a');a.className='kr-link';a.href=url;a.dataset.releasePath=item.releasePath||'';a.textContent=name+' ↗';a.target='_blank';a.rel='noopener noreferrer';a.onclick=()=>audio.pause();box.querySelector('.kr-links').append(a);
  }
  function play(){
   stopEmbed();if(current&&current!==audio)current.pause();current=audio;
   audio.play().catch(e=>{if(e.name!=='AbortError')prompt.textContent='Preview unavailable. Listen on your preferred service.'});
  }
  toggle.onclick=()=>audio.paused?play():audio.pause();
  let measured=false;
  audio.onplay=()=>{if(!measured){measured=true;reportPreview(item,'local');}toggle.textContent='Ⅱ Pause';box.classList.remove('kr-end');prompt.textContent='Listen to the full track'};
  audio.onpause=()=>toggle.textContent='▶ Play';
  audio.ontimeupdate=()=>{if(audio.duration){seek.value=audio.currentTime/audio.duration;time.textContent=fmt(audio.currentTime)+' / '+fmt(Math.ceil(audio.duration))}};
  seek.oninput=()=>{if(audio.duration)audio.currentTime=Number(seek.value)*audio.duration};
  audio.onended=()=>{box.classList.add('kr-end');prompt.textContent='Want to hear the rest? Play the full track';toggle.textContent='↻ Replay'};
  if(modal){
   const close=document.createElement('button');close.textContent='×';close.className='kr-close';close.setAttribute('aria-label','Close preview');close.onclick=()=>modal.close();box.prepend(close);
   modal.onclose=()=>{audio.pause();modal.remove()};modal.append(box);document.body.append(modal);modal.showModal();play();
  }
  return box;
 }
 const path=location.pathname.replace(/index\.html$/,'').replace(/listen\/$/,'');
 const item=list[path],anchor=document.querySelector('.release-overview,.destination-content .intro');
 if(item&&anchor)anchor.after(player({...item,releasePath:path}));
 for(const card of document.querySelectorAll('a.catalog-card,article.card')){
  const link=card.matches('a')?card:card.querySelector('a[href]');if(!link)continue;
  const info=list[link.pathname];if(!info)continue;
  const btn=document.createElement('button');btn.type='button';btn.className='kr-play';btn.textContent=info.kind==='embed'?'▶ Preview':'▶ Preview · '+Math.ceil(info.seconds)+'s';
  btn.setAttribute('aria-label','Preview '+info.title);
  btn.onclick=e=>{e.preventDefault();e.stopPropagation();player({...info,releasePath:link.pathname},document.createElement('dialog'))};
  if(card.matches('a')){
   const wrap=document.createElement('div');wrap.style.cssText='display:flex;flex-direction:column;min-width:0';
   card.before(wrap);wrap.append(card,btn);wrap.style.display=card.hidden?'none':'flex';
   new MutationObserver(()=>{wrap.style.display=card.hidden?'none':'flex'}).observe(card,{attributes:true,attributeFilter:['hidden']});
  }else (card.querySelector('.card-body')||card).append(btn);
 }
 addEventListener('pagehide',()=>{current?.pause();stopEmbed();});
})();
