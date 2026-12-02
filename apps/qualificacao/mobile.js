/* Presentation adapter. Never calls a data mutation or duplicates a privileged action. */
(() => {
 'use strict';
 const mq=matchMedia('(max-width:850px)'), root=document.documentElement;
 const search=document.getElementById('search-family'), footer=document.querySelector('main > footer > div');
 if(!search||!footer)return;
 const bar=search.parentElement, moves=[];
 let enabled=false, observer=null, host=null, scheduled=false;
 const panel=document.createElement('div');panel.className='qt-filter-panel';panel.id='qt-mobile-filters';panel.hidden=true;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='qt-filter-toggle';toggle.setAttribute('aria-label','Filtros');toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
 toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>';
 toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));};
 const nav=document.createElement('nav');nav.className='qt-nav';nav.setAttribute('aria-label','Ferramentas de qualificação');
 const controls=[['button[onclick="abrirModalPreAnalise()"]','Analisar CNPJ'],['button[onclick="abrirModalPesquisaManual()"]','Consultar CNAEs'],['#btn-mais-opcoes','Mais opções']];
 const labels=[];
 function move(node,dest){if(!node)return;const marker=document.createComment('qt-mobile-original');node.before(marker);moves.push([node,marker]);dest.append(node);}
 function immersive(on){
  if(on&&!host){try{const frame=window.frameElement;if(!frame||parent===window)return;const style=parent.document.createElement('style');style.textContent='iframe.qt-mobile-immersive-frame{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;z-index:2147483000!important;border:0!important;background:#0f172a!important}';parent.document.head.append(style);frame.classList.add('qt-mobile-immersive-frame');host={frame,style};}catch{/* cross-origin: keep local layout */}}
  else if(!on&&host){host.frame.classList.remove('qt-mobile-immersive-frame');host.style.remove();host=null;}
 }
 function sync(){scheduled=false;if(!enabled)return;const open=[...document.querySelectorAll('body > .fixed.inset-0')].some(el=>!el.classList.contains('hidden')&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden');root.classList.toggle('qt-overlay-open',open);immersive(open);}
 function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(sync);}}
 function enable(){if(enabled)return;enabled=true;root.classList.add('qt-mobile');
  search.after(toggle,panel);
  const type=document.getElementById('filter-type'), op=document.getElementById('filter-cnae-operador'), third=document.getElementById('filter-terceirizado'), pending=document.getElementById('filter-pendencias');
  for(const el of [type,op?.parentElement,third?.closest('label'),document.querySelector('label[for="filter-pendencias"]'),pending])move(el,panel);
  footer.append(nav);
  for(const [selector,label] of controls){const el=bar.querySelector(selector);if(!el)continue;move(el,nav);const span=document.createElement('span');span.textContent=label;el.append(span);labels.push(span);}
  observer=new MutationObserver(queue);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']});sync();
 }
 function disable(){if(!enabled)return;enabled=false;observer?.disconnect();immersive(false);if(typeof window.fecharMenuMaisOpcoes==='function')window.fecharMenuMaisOpcoes();for(const label of labels.splice(0))label.remove();for(const [node,marker] of moves.splice(0).reverse())marker.replaceWith(node);nav.remove();panel.remove();toggle.remove();panel.hidden=true;toggle.setAttribute('aria-expanded','false');root.classList.remove('qt-mobile','qt-overlay-open');}
 function change(){mq.matches?enable():disable();}
 mq.addEventListener('change',change);window.addEventListener('pagehide',()=>immersive(false));window.addEventListener('pageshow',()=>{change();queue();});change();
})();
