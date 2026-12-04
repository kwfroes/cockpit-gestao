/* Motor de novidades Cockpit 1.2.0 — independente da lógica dos módulos. */
(() => {
  'use strict';
  const read = key => {try{return localStorage.getItem(key)}catch{return null}};
  const write = (key,value) => {try{localStorage.setItem(key,value)}catch{}};
  const node = (tag,cls,text) => {const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
  // PDF.js sob demanda, mesma versão utilizada pela Central PDF.
  let pdfModule;
  function loadPDF(){
    if(!pdfModule)pdfModule=import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs').then(m=>{
      m.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return m;
    }).catch(e=>{pdfModule=null;throw e});
    return pdfModule;
  }
  function preview(file,allowed,restoreFocus){
    const dlg=node('dialog');dlg.id='cockpit-manual-preview';dlg.setAttribute('aria-labelledby','cmp-title');
    const header=node('div','cmp-header'),title=node('h2',null,'Manual de utilização');title.id='cmp-title';
    const close=node('button','cmp-close','Fechar');close.type='button';header.append(title,close);
    const controls=node('div','cmp-controls'),prev=node('button',null,'‹ Anterior'),next=node('button',null,'Próxima ›'),counter=node('span','cmp-counter','Preparando…'),download=node('button','cmp-download','Baixar PDF');
    for(const b of [prev,next,download])b.type='button';
    prev.disabled=next.disabled=true;controls.append(prev,counter,next,download);
    const area=node('div','cmp-area'),status=node('p','cmp-status','Carregando visualizador…'),canvas=node('canvas');status.setAttribute('role','status');canvas.hidden=true;area.append(status,canvas);
    dlg.append(header,controls,area);document.body.append(dlg);
    let disposed=false,doc,task,renderTask,page=1,serial=0;
    function cleanup(){
      if(disposed)return;disposed=true;serial++;
      try{renderTask?.cancel()}catch{}
      try{Promise.resolve(task?.destroy()).catch(()=>{})}catch{}
      canvas.width=canvas.height=0;dlg.remove();if(allowed()&&restoreFocus?.isConnected)restoreFocus.focus({preventScroll:true});
    }
    dlg.addEventListener('close',cleanup);
    dlg.addEventListener('cancel',e=>{e.preventDefault();dlg.close()});
    close.onclick=()=>dlg.close();
    download.onclick=()=>{if(allowed()&&!disposed)window.CockpitGuidePDF.save(file)};
    function update(){counter.textContent=page+' / '+doc.numPages;prev.disabled=page<=1;next.disabled=page>=doc.numPages}
    async function render(){
      const token=++serial;
      if(renderTask){try{renderTask.cancel();await renderTask.promise}catch{}}
      if(disposed||token!==serial)return;
      try{
        const p=await doc.getPage(page);if(disposed||token!==serial)return;
        const original=p.getViewport({scale:1}),width=Math.max(100,Math.min(1100,area.clientWidth-24));
        const ratio=Math.min(2,window.devicePixelRatio||1),viewport=p.getViewport({scale:width/original.width*ratio});
        canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.style.width=(viewport.width/ratio)+'px';canvas.style.height='auto';
        renderTask=p.render({canvasContext:canvas.getContext('2d'),viewport});await renderTask.promise;
        if(disposed||token!==serial)return;canvas.hidden=false;status.textContent='';area.scrollTop=0;update();
      }catch(e){if(!disposed&&token===serial){status.textContent='Não foi possível exibir a página. Você ainda pode baixar o PDF.';update()}}
    }
    prev.onclick=()=>{if(doc&&page>1){page--;update();void render()}};
    next.onclick=()=>{if(doc&&page<doc.numPages){page++;update();void render()}};
    dlg.showModal();close.focus();
    void (async()=>{try{
      const pdfjs=await loadPDF();if(disposed||!allowed())return;
      const bytes=await file.blob.arrayBuffer();if(disposed||!allowed())return;
      task=pdfjs.getDocument({data:new Uint8Array(bytes)});doc=await task.promise;
      if(disposed||!allowed())return;update();await render();
    }catch{if(!disposed){status.textContent='Visualização indisponível neste navegador ou conexão. Você ainda pode baixar o PDF.';counter.textContent='PDF';}}})();
    return ()=>{if(dlg.open)dlg.close();else cleanup()};
  }
  function create({moduleId,version,trigger,legacyKey,legacyValue,allowed=()=>true,config='data/novidades.json'}) {
    const key='cockpit.news.'+moduleId;
    let data, pending, checked=false, opening=false, dialog, previousFocus, acknowledge=true, closePreview, generation=0;
    const button=typeof trigger==='string'?document.getElementById(trigger):trigger;
    async function load(){
      if(data)return data;
      if(!pending)pending=(async()=>{
        const url=new URL(config,document.baseURI);
        if(url.origin!==location.origin)throw Error('Configuração externa não permitida.');
        url.searchParams.set('v',version);
        const res=await fetch(url,{cache:'no-cache'});
        if(!res.ok)throw Error('Não foi possível carregar as novidades.');
        const d=await res.json();
        if(d.version!==version||typeof d.app!=='string'||!Array.isArray(d.novidades)||!d.novidades.length||d.novidades.length>30||!d.novidades.every(x=>typeof x==='string'&&x.trim()&&x.length<=1000)||d.manual!=='data/guia.json')throw Error('Configuração de novidades inválida ou desatualizada.');
        return data=d;
      })().finally(()=>{pending=null});
      return pending;
    }
    function draw(d,error){
      if(!dialog){
        dialog=node('dialog');dialog.id='cockpit-release-dialog';dialog.setAttribute('aria-labelledby','crn-title');
        dialog.addEventListener('close',()=>{
          generation++;closePreview?.();closePreview=null;
          if(acknowledge&&data&&allowed())write(key,version);
          if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
        });
        dialog.addEventListener('cancel',e=>{if(!e.isTrusted){e.preventDefault();acknowledge=false;dialog.close()}});
        document.body.append(dialog);
      }
      const body=node('div','crn-body'),heading=node('div','crn-heading'),title=node('h2',null,'O que há de novo');
      title.id='crn-title';
      const icon=node('span','crn-icon','✦'),labels=node('div','crn-labels');icon.setAttribute('aria-hidden','true');
      labels.append(title,node('span','crn-version','Versão '+version));heading.append(icon,labels);
      if(d)body.append(node('p','crn-intro','Confira as melhorias desta atualização.'));
      if(d){
        const list=node('ul');for(const item of d.novidades)list.append(node('li',null,item));body.append(list);
      }
      const status=node('p','crn-status',error||'');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      const actions=node('div','crn-actions'),view=node('button','crn-download','Visualizar manual'),download=node('button','crn-download','Baixar PDF');
      view.type=download.type='button';
      let file,working=false;
      async function run(show){
        if(!allowed()||working)return;
        working=true;view.disabled=download.disabled=true;status.textContent='Gerando manual…';
        const ticket=generation;
        try{
          if(!window.CockpitGuidePDF)throw Error();
          file??=await window.CockpitGuidePDF.generate('data/guia.json?v='+encodeURIComponent(version),{expectedVersion:version});
          if(ticket!==generation||!dialog.open||!allowed())return;
          status.textContent='';
          if(show){closePreview?.();closePreview=preview(file,allowed,view)}
          else window.CockpitGuidePDF.save(file);
        }catch{if(ticket===generation)status.textContent='Não foi possível gerar o manual. Tente novamente.'}
        finally{working=false;view.disabled=download.disabled=false}
      }
      view.onclick=()=>void run(true);download.onclick=()=>void run(false);
      actions.append(view,download);body.append(actions,status);
      const close=node('button','crn-close','Entendi');close.type='button';close.autofocus=true;close.onclick=()=>dialog.close();
      const footer=node('div','crn-footer');footer.append(close);
      dialog.replaceChildren(heading,body,footer);
      previousFocus=document.activeElement;acknowledge=!error;dialog.showModal();
    }
    async function open(){
      if(!allowed()||opening||dialog?.open)return;
      opening=true;
      try{const d=await load();if(allowed())draw(d)}
      catch{if(allowed())draw(null,'Não foi possível carregar as novidades. Tente novamente.')}
      finally{opening=false}
    }
    async function check(){
      if(checked||!allowed())return;checked=true;
      const migrated=legacyKey&&read(legacyKey)===(legacyValue??version);
      if(migrated)write(key,version);
      if(read(key)!==version&&!migrated)await open();
    }
    if(button)button.setAttribute('aria-haspopup','dialog');
    return {open,check,close(){generation++;closePreview?.();closePreview=null;if(dialog?.open){acknowledge=false;dialog.close()}}};
  }
  window.CockpitReleaseNotes={create};
})();
