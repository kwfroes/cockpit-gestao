/* Cockpit Home — paisagem dinâmica 1.1.0. Sem chamadas meteorológicas próprias. */
(() => {
  'use strict';
  const root=document.getElementById('dynamic-bg');
  if(!root)return;
  const base=new URL('../img/sky/',document.currentScript.src);
  const files={dawn:'amanhecer.webp',day:'dia.webp',dusk:'entardecer.webp',night:'noite.webp'};
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  const clock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const getClock=now=>{const p=Object.fromEntries(clock.formatToParts(now).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,min:+p.hour*60+ +p.minute+ +p.second/60}};
  function times(date){
    try{
      const d=JSON.parse(localStorage.getItem('cockpit_weather_cache'))?.data?.daily;
      const sr=d?.sunrise?.[0],ss=d?.sunset?.[0];
      const parse=s=>{if(typeof s!=='string'||s.slice(0,10)!==date)return NaN;const m=s.match(/T(\d{2}):(\d{2})/);return m?+m[1]*60+ +m[2]:NaN};
      const rise=parse(sr),set=parse(ss);
      if(rise>=240&&rise<=540&&set>=900&&set<=1260&&set-rise>480)return {rise,set,source:'Open-Meteo'};
    }catch{}
    return {rise:330,set:1065,source:'estimativa'};
  }
  function mode(){
    if(localStorage.getItem('cockpit_bg_enabled')!=='true')return 'off';
    return localStorage.getItem('cockpit_bg_mode')==='solar'?'solar':'weather';
  }
  function conditions(date,min,now){
    const clear={kind:'clear',cloud:0,wind:0,rain:0,available:false};
    try{
      const cache=JSON.parse(localStorage.getItem('cockpit_weather_cache')),d=cache?.data;
      if(!d||d.hourly?.time?.[0]?.slice(0,10)!==date||!Number.isFinite(cache.t)||now-cache.t>45*60000||cache.t>now+60000)return clear;
      const h=Math.floor(min/60),c=d.current||{},a=d.hourly||{};
      const n=(...v)=>{for(const x of v)if(x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x)))return Number(x);return NaN};
      const code=n(c.weather_code,a.weathercode?.[h],a.weather_code?.[h]),cover=n(c.cloud_cover,a.cloud_cover?.[h]),wind=n(c.wind_speed_10m,a.wind_speed_10m?.[h]);
      if(!Number.isFinite(code)&&!Number.isFinite(cover))return clear;
      let kind='clear',rain=0;
      if([95,96,99].includes(code)){kind='storm';rain=.9}
      else if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)){kind='rain';rain=[51,53,56,61,80].includes(code)?.35:[65,67,82].includes(code)?.85:.6}
      else if([45,48].includes(code))kind='fog';
      else if(code===3||cover>=80)kind='overcast';
      else if(code===1||code===2||cover>=20)kind='cloudy';
      const cloud=clamp(Number.isFinite(cover)?cover/100:kind==='clear'?0:kind==='cloudy'?.5:.95);
      return {kind,cloud,wind:clamp(Number.isFinite(wind)?wind:0,0,100),rain,available:true};
    }catch{return clear}
  }
  function weights(m,r,s){
    const points=[[0,'night'],[r-55,'night'],[r,'dawn'],[r+75,'day'],[s-75,'day'],[s,'dusk'],[s+55,'night'],[1440,'night']];
    for(let i=1;i<points.length;i++){const [b,k]=points[i],[a,j]=points[i-1];if(m<=b){const t=smooth((m-a)/Math.max(1,b-a));return j===k?{[j]:1}:{[j]:1-t,[k]:t}}}
    return {night:1};
  }
  const make=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;root.append(e);return e};
  root.setAttribute('aria-hidden','true');root.classList.add('cockpit-landscape');
  const layers={};const loaded=new Map();
  for(const k of Object.keys(files)){const img=make('img','sky-landscape');img.alt='';img.decoding='async';layers[k]=img}
  // Lazy load only the current pair; an unavailable asset retains original static fallback.
  function loadLayer(k){if(loaded.has(k))return loaded.get(k);const img=layers[k];const p=new Promise(resolve=>{img.onload=()=>resolve(true);img.onerror=()=>{loaded.delete(k);resolve(false)};img.src=new URL(files[k],base).href});loaded.set(k,p);return p}
  const overlay=make('div','sky-overlay');
  const sprite=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;overlay.append(e);return e};
  const stars=sprite('div','sky-stars');
  for(let i=0;i<64;i++){const el=document.createElement('i');el.style.left=((i*73.37+9)%100)+'%';el.style.top=((i*39.71+4)%100)+'%';el.style.setProperty('--star-alpha',String(.25+(i%5)*.14));el.style.setProperty('--star-size',i%8===0?'2px':'1px');el.style.setProperty('--star-delay',-(i%11)+'s');stars.append(el)}
  const sun=sprite('img','sky-astro sky-sun'),moon=sprite('img','sky-astro sky-moon');sun.alt=moon.alt='';sun.decoding=moon.decoding='async';
  const clouds=[sprite('img','sky-cloud sky-cloud-1'),sprite('img','sky-cloud sky-cloud-2')];for(const c of clouds){c.alt='';c.decoding='async'}
  const weatherVeil=make('div','sky-weather-veil'),fog=make('div','sky-fog');
  const weatherClouds=[sprite('img','sky-weather-cloud sky-weather-cloud-1'),sprite('img','sky-weather-cloud sky-weather-cloud-2'),sprite('img','sky-weather-cloud sky-weather-cloud-3')];
  for(const c of weatherClouds){c.alt='';c.decoding='async'}
  make('div','sky-storm-glow');
  const rainCanvas=make('canvas','sky-rain');let ctx=null;try{ctx=rainCanvas.getContext('2d')}catch{}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let rainRAF=0,rainAmount=0,rainWind=0,rainLast=0,drops=[],rainW=0,rainH=0;
  function stopRain(){if(rainRAF)cancelAnimationFrame(rainRAF);rainRAF=0;rainLast=0;rainCanvas.classList.remove('sky-rain-active');ctx?.clearRect(0,0,rainW,rainH)}
  function rainFrame(t){
    rainRAF=0;if(!rainAmount||document.hidden||!visible||reduced.matches||!ctx){stopRain();return}
    if(!rainLast||t-rainLast>=33){
      const dt=rainLast?Math.min(.08,(t-rainLast)/1000):.033;rainLast=t;
      ctx.clearRect(0,0,rainW,rainH);ctx.strokeStyle='rgba(208,226,244,.62)';ctx.lineWidth=1;ctx.beginPath();
      for(const d of drops){d.y+=d.speed*dt;d.x+=rainWind*3*dt;if(d.y>rainH+20){d.y=-20;d.x=Math.random()*rainW}if(d.x>rainW+20)d.x=-20;ctx.moveTo(d.x,d.y);ctx.lineTo(d.x+rainWind*.13,d.y+d.len)}
      ctx.stroke();
    }
    rainRAF=requestAnimationFrame(rainFrame);
  }
  function setRain(amount,wind){
    rainAmount=amount;rainWind=wind;
    if(!amount||!ctx||reduced.matches){stopRain();return}
    const r=root.getBoundingClientRect(),w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height)),count=Math.round(24+amount*75);
    if(rainW!==w||rainH!==h||drops.length!==count){rainW=w;rainH=h;rainCanvas.width=w;rainCanvas.height=h;drops=Array.from({length:count},()=>({x:Math.random()*w,y:Math.random()*h,len:10+Math.random()*13,speed:320+Math.random()*260}))}
    rainCanvas.classList.add('sky-rain-active');if(!rainRAF)rainRAF=requestAnimationFrame(rainFrame);
  }
  function applyWeather(wx,active,day){
    const kind=active&&wx.available?wx.kind:'solar';
    root.dataset.weather=kind;root.dataset.weatherSource=active&&wx.available?'Open-Meteo':'ciclo solar';
    const severe=kind==='rain'||kind==='storm',overcast=kind==='overcast'||severe,cloud=active&&wx.available?wx.cloud:0;
    root.style.setProperty('--sky-wind-duration',Math.round(clamp(230-wx.wind*4,65,240))+'s');
    root.style.setProperty('--sky-cloud-opacity',String(overcast?.92:kind==='cloudy'?.55+cloud*.35:0));
    root.style.setProperty('--sky-weather-dim',String(severe?(kind==='storm'?.72:.48):kind==='overcast'?.38:kind==='fog'?.18:0));
    root.style.setProperty('--sky-fog-opacity',kind==='fog'?'.65':'0');
    weatherClouds.forEach((c,i)=>{if(overcast||kind==='cloudy')setImage(c,i===1?'nuvem-02.webp':'nuvem-01.webp')});
    setRain(active&&wx.available?wx.rain:0,wx.wind);
    return severe?.06:kind==='overcast'?.12:kind==='fog'?.35:kind==='cloudy'?clamp(1-cloud*.68):1;
  }
  const phase=now=>{const age=((now.getTime()-Date.UTC(2000,0,6,18,14))/86400000%29.530588+29.530588)%29.530588;return age/29.530588};
  const setImage=(e,name)=>{const url=new URL(name,base).href;if(e.getAttribute('src')!==url)e.src=url};
  // Motion is decorative, not an ephemeris. Lunar phase is an approximation.
  function place(el,p,horizon,opacity){el.style.left=(7+86*p)+'%';el.style.top=(100-(100-9/Math.max(horizon,1)*100)*Math.sin(Math.PI*p))+'%';el.style.opacity=String(opacity)}
  let tickId=0, visible=true,lastRun=0,enabled=false;
  if('IntersectionObserver' in window){new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;update(true)}).observe(root)}
  function update(force=false){
    const selected=mode(),on=selected!=='off';
    if(!on||document.hidden||!visible){stopRain();tickId++;root.classList.toggle('sky-paused',true);root.classList.toggle('opacity-0',!on);root.classList.toggle('opacity-20',on);enabled=on;return}
    root.classList.remove('sky-paused');root.classList.remove('opacity-0');root.classList.add('opacity-20');
    if(!force&&enabled&&Date.now()-lastRun<15000)return;enabled=true;lastRun=Date.now();
    const now=new Date(),{date,min}=getClock(now),{rise,set,source}=times(date),w=weights(min,rise,set);const ticket=++tickId;
    root.dataset.solarSource=source;
    const keys=Object.keys(layers).filter(k=>(w[k]||0)>0);
    if(!root.style.backgroundImage&&!Object.values(layers).some(l=>Number(l.style.opacity)>0))root.style.backgroundImage='url('+new URL('../'+(min<rise||min>set?'noite':min<720?'manha':'tarde')+'.png',base).href+')';
    Promise.all(keys.map(loadLayer)).then(ok=>{if(ticket!==tickId||!enabled||!ok.every(Boolean))return;for(const k of Object.keys(layers)){layers[k].style.opacity=String(k===keys[0]?1:w[k]||0)}root.style.backgroundImage='none'});
    const rect=root.getBoundingClientRect(),imageH=Math.max(rect.height,rect.width/(836/470)),horizon=clamp(((rect.height-imageH)/2+.48*imageH)/Math.max(1,rect.height)*100,15,70);
    root.style.setProperty('--sky-horizon',horizon+'%');
    const day=min>=rise&&min<=set,nightOpacity=clamp(w.night||0),wx=conditions(date,min,now.getTime()),attenuation=applyWeather(wx,selected==='weather',day);stars.style.opacity=String(nightOpacity*attenuation);
    if(day){setImage(sun,'sol.webp');place(sun,clamp((min-rise)/(set-rise)),horizon,attenuation);moon.style.opacity='0'}
    else{sun.style.opacity='0';const p=phase(now),elapsed=min>set?min-set:min+1440-set,duration=1440-set+rise;const lunarOpacity=p<.055||p>.945?0:clamp(nightOpacity*1.2);setImage(moon,p>.38&&p<.62?'lua-cheia.webp':p<.5?'lua-crescente.webp':'lua-minguante.webp');place(moon,clamp(elapsed/duration),horizon,lunarOpacity*attenuation)}
    if(day){setImage(clouds[0],'nuvem-01.webp');setImage(clouds[1],'nuvem-02.webp')}
    root.classList.toggle('sky-day',day&&(selected==='solar'||!wx.available));
  }
  document.addEventListener('visibilitychange',()=>update(true));window.addEventListener('resize',()=>update(true));window.addEventListener('storage',e=>{if(e.key==='cockpit_weather_cache'||e.key==='cockpit_bg_enabled'||e.key==='cockpit_bg_mode')update(true)});
  reduced.addEventListener?.('change',()=>update(true));
  window.CockpitDynamicSky={update,mode};
  update(true);
})();
