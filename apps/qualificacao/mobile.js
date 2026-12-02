/* Presentation adapter. Never calls a data mutation or duplicates a privileged action. */
(() => {
 'use strict';
 const mq=matchMedia('(max-width:850px)'), root=document.documentElement;
 const search=document.getElementById('search-family'), footer=document.querySelector('main > footer > div');
 if(!search||!footer)return;
 const bar=search.parentElement, moves=[];
 let extras=[]; let enabled=false, observer=null, host=null, scheduled=false;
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
 function addExtra(node){extras.push(node);return node;}
 function action(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;}
 function setupExtras(){
  const done=addExtra(action('Exibir resultados',()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false');}));done.className='qt-filter-done';panel.append(done);
  const menu=document.getElementById('menu-mais-opcoes');if(menu){const close=addExtra(action('Fechar ×',()=>window.fecharMenuMaisOpcoes?.()));close.className='qt-menu-close';close.textContent='×';close.setAttribute('aria-label','Fechar menu');const heading=addExtra(document.createElement('div'));heading.className='qt-menu-heading';const title=document.createElement('strong');title.textContent='Mais opções';heading.append(title,close);menu.prepend(heading);}
  const fila=document.getElementById('reanalise-fila-stats'), filaControls=document.getElementById('reanalise-filtro-escopo')?.parentElement;
  if(filaControls)filaControls.classList.add('qt-fila-controls');
  for(const [target,label] of [[filaControls,'Filtros e ações'],[fila,'Indicadores da fila']]){
   if(!target)continue;target.classList.add('qt-fold-target','qt-collapsed');
   const b=addExtra(action(label+' ▾',()=>{const closed=target.classList.toggle('qt-collapsed');b.textContent=label+(closed?' ▾':' ▴');b.setAttribute('aria-expanded',String(!closed));}));b.className='qt-fold-toggle';b.setAttribute('aria-expanded','false');target.before(b);
  }
  const formActions=document.querySelector('#family-form button[type=submit]')?.parentElement;if(formActions)formActions.classList.add('qt-form-actions');
  const summary=document.getElementById('catalogo-cnaes-resumo'), tools=document.getElementById('catalogo-cnaes-busca')?.parentElement, actions=document.getElementById('catalogo-cnaes-btn-ibge')?.parentElement;
  if(summary&&tools&&actions){tools.classList.add('qt-catalog-tools');actions.classList.add('qt-catalog-actions','qt-collapsed');summary.classList.add('qt-collapsed');
   for(const [target,label] of [[summary,'Indicadores'],[actions,'Ações do catálogo']]){const b=addExtra(action(label+' ▾',()=>{const closed=target.classList.toggle('qt-collapsed');b.setAttribute('aria-expanded',String(!closed));b.textContent=label+(closed?' ▾':' ▴');}));b.className='qt-catalog-toggle';b.setAttribute('aria-expanded','false');tools.insertBefore(b,actions);}
  }
 }
 function sync(){scheduled=false;if(!enabled)return;const open=[...document.querySelectorAll('body > .fixed.inset-0')].some(el=>!el.classList.contains('hidden')&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden');root.classList.toggle('qt-overlay-open',open);const menu=document.getElementById('menu-mais-opcoes');const menuOpen=menu&&!menu.classList.contains('hidden')&&getComputedStyle(menu).display!=='none';immersive(open||menuOpen);const active=['filter-type','filter-cnae-operador','filter-pendencias'].some(id=>!!document.getElementById(id)?.value)||!!document.getElementById('filter-terceirizado')?.checked;toggle.classList.toggle('qt-active',active);}
 function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(sync);}}
 function enable(){if(enabled)return;enabled=true;root.classList.add('qt-mobile');
  search.after(toggle,panel);search.dataset.qtOriginalPlaceholder=search.placeholder;search.placeholder="Buscar família ou documento";
  const type=document.getElementById('filter-type'), op=document.getElementById('filter-cnae-operador'), third=document.getElementById('filter-terceirizado'), pending=document.getElementById('filter-pendencias');
  for(const el of [type,op?.parentElement,third?.closest('label'),document.querySelector('label[for="filter-pendencias"]'),pending])move(el,panel);
  footer.append(nav);
  for(const [selector,label] of controls){const el=bar.querySelector(selector);if(!el)continue;move(el,nav);const span=document.createElement('span');span.textContent=label;el.append(span);labels.push(span);}
  setupExtras();panel.addEventListener("change",queue);observer=new MutationObserver(queue);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']});sync();
 }
 function disable(){if(!enabled)return;enabled=false;observer?.disconnect();extras.splice(0).forEach(n=>n.remove());search.placeholder=search.dataset.qtOriginalPlaceholder;delete search.dataset.qtOriginalPlaceholder;document.querySelectorAll(".qt-catalog-tools,.qt-catalog-actions,.qt-collapsed,.qt-fold-target,.qt-fila-controls,.qt-form-actions").forEach(n=>n.classList.remove("qt-catalog-tools","qt-catalog-actions","qt-collapsed","qt-fold-target","qt-fila-controls","qt-form-actions"));panel.removeEventListener("change",queue);immersive(false);if(typeof window.fecharMenuMaisOpcoes==='function')window.fecharMenuMaisOpcoes();for(const label of labels.splice(0))label.remove();for(const [node,marker] of moves.splice(0).reverse())marker.replaceWith(node);nav.remove();panel.remove();toggle.remove();panel.hidden=true;toggle.setAttribute('aria-expanded','false');root.classList.remove('qt-mobile','qt-overlay-open');}
 function change(){mq.matches?enable():disable();}
 mq.addEventListener('change',change);window.addEventListener('pagehide',()=>immersive(false));window.addEventListener('pageshow',()=>{change();queue();});change();
})();

/* 1.0.3: reversible adapters for dynamically rendered consultation results. */
(() => {
 const mq=matchMedia('(max-width:850px)');
 const undo=new Map(); let observer, pending=false;
 function adapt(key,fn){if(!key||undo.has(key))return;const restores=[];undo.set(key,restores);fn((f)=>restores.push(f));}
 function label(el,value,restore){if(!el)return;const n=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(!n)return;const old=n.textContent;n.textContent=value;restore(()=>n.textContent=old);}
 function fold(target,title,restore){if(!target)return;const b=document.createElement('button');b.type='button';b.className='qt-result-fold';b.textContent=title+' ▾';b.setAttribute('aria-expanded','false');target.before(b);target.classList.add('qt-result-collapsed');b.onclick=()=>{const closed=target.classList.toggle('qt-result-collapsed');b.textContent=title+(closed?' ▾':' ▴');b.setAttribute('aria-expanded',String(!closed));};restore(()=>{b.remove();target.classList.remove('qt-result-collapsed');});}
 function scan(){pending=false;if(!mq.matches)return;for(const [key] of undo)if(!key.isConnected)undo.delete(key);
 const modal=document.getElementById('modal-analise-cnpj');
 adapt(modal,restore=>{const shell=modal.firstElementChild, body=shell.children[1], footer=shell.lastElementChild, summary=body.firstElementChild;
 label(shell.querySelector('h3'),shell.querySelector('h3').textContent.includes('Múltiplos')?'Análise de CNAEs':'Análise de CNPJ',restore);
 const search=modal.querySelector('#modal-search');if(search){const old=search.placeholder;search.placeholder='Buscar família ou CNAE';restore(()=>search.placeholder=old);}
 for(const [id,name] of [['familias','Famílias'],['cnaes','CNAEs']]){const b=modal.querySelector('#tab-btn-'+id);if(b)label(b,name+' '+(b.textContent.match(/\(\d+\)/)||[''])[0],restore);}
 const request=modal.querySelector('#tab-content-solicitacao');if(request&&!request.classList.contains('hidden'))modal.querySelector('#tab-btn-familias')?.click();
 const stats=summary.lastElementChild;const percent=stats?.lastElementChild?.textContent.match(/(\d+)%/);if(percent){const progress=document.createElement('progress');progress.className='qt-match-progress';progress.max=100;progress.value=Number(percent[1]);progress.setAttribute('aria-label','Taxa de relacionamento');stats.after(progress);restore(()=>progress.remove());}
 const details=summary.querySelector('.grid');if(details)fold(details,'Dados da empresa',restore);
 const next=footer.querySelector('button[onclick*="upload-cnpj"]');label(next,'Novo PDF',restore);
 const filter=footer.querySelector('button[onclick^="aplicarFiltroDeAnalise"]');label(filter,'Filtrar lista',restore);
 const reports=[...footer.querySelectorAll('button[onclick^="gerarRelatorioPDF"]')];if(reports.length){const group=document.createElement('div');group.className='qt-report-group';const toggle=document.createElement('button');toggle.type='button';toggle.className='qt-report-toggle';toggle.textContent='Relatórios ▾';toggle.setAttribute('aria-expanded','false');const list=document.createElement('div');list.className='qt-report-list';list.hidden=true;group.append(toggle,list);reports[0].before(group);for(const b of reports){const mark=document.createComment('qt-report');b.before(mark);list.append(b);restore(()=>mark.replaceWith(b));}toggle.onclick=()=>{list.hidden=!list.hidden;toggle.setAttribute('aria-expanded',String(!list.hidden));};restore(()=>group.remove());}
 });
 const ibge=document.getElementById('modal-busca-cnae');adapt(ibge,restore=>label(ibge.querySelector('h3'),'Consultar CNAE · IBGE',restore));
 const result=document.querySelector('#ibge-cnae-result > div:has(#aba-ibge-atividades)');adapt(result,restore=>{const code=result.firstElementChild;const digits=code.textContent.trim();if(/^\d{7}$/.test(digits))label(code,digits.replace(/^(\d{4})(\d)(\d{2})$/,'$1-$2/$3'),restore);const hierarchy=result.querySelector('h3')?.nextElementSibling;fold(hierarchy,'Classificação hierárquica',restore);const notes=result.querySelector('#aba-ibge-observacoes');if(notes)label(notes,notes.textContent.replace('Observações','Notas').trim(),restore);});
 }
 function queue(){if(!pending){pending=true;requestAnimationFrame(scan);}}
 function change(){if(mq.matches){observer?.disconnect();observer=new MutationObserver(queue);observer.observe(document.body,{childList:true,subtree:true});scan();}else{observer?.disconnect();for(const restores of undo.values())for(const f of restores)f();undo.clear();}}
 mq.addEventListener('change',change);change();
})();

/* 1.0.5 — reversible labels and removal of the automatic empty edit row. */
(() => {
 const mq=matchMedia('(max-width:850px)');
 const originals=new Map(); let observer, queued=false, wrapped, originalOpen;
 function replaceText(el,value){if(!el||originals.has(el))return;const n=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(!n)return;const old=n.textContent;originals.set(el,()=>n.textContent=old);n.textContent=value;}
 function placeholder(el,value){if(!el||originals.has(el))return;const old=el.placeholder;originals.set(el,()=>el.placeholder=old);el.placeholder=value;}
 function scan(){queued=false;if(!mq.matches)return;
  for(const [el] of originals)if(!el.isConnected)originals.delete(el);
  replaceText(document.querySelector('#modal-reanalise-juridica h3'),'Fila de trabalho');
  for(const [id,value] of [['input-incluir-familia-ibge','Buscar família...'],['catalogo-cnaes-busca','Buscar CNAE ou atividade...'],['export-json-search','Buscar ramo...'],['novo-documento-nome','Nome do documento']])placeholder(document.getElementById(id),value);
  if(!wrapped&&typeof window.openFamilyForm==='function'){
   originalOpen=window.openFamilyForm;
   wrapped=function(...args){const result=originalOpen.apply(this,args);if(mq.matches&&args[0]!=null){const rows=document.getElementById('cnae-rows-container');const first=rows?.firstElementChild;const code=first?.querySelector('.cnae-code');const desc=first?.querySelector('.cnae-desc');if(rows?.children.length>1&&code&&desc&&!code.value.trim()&&!desc.value.trim())first.remove();}return result;};
   window.openFamilyForm=wrapped;
  }
 }
 function queue(){if(!queued){queued=true;requestAnimationFrame(scan);}}
 function change(){if(mq.matches){observer?.disconnect();observer=new MutationObserver(queue);observer.observe(document.body,{childList:true,subtree:true});scan();}else{observer?.disconnect();for(const restore of originals.values())restore();originals.clear();if(wrapped&&window.openFamilyForm===wrapped)window.openFamilyForm=originalOpen;wrapped=null;}}
 mq.addEventListener('change',change);window.addEventListener('load',queue);change();
})();
