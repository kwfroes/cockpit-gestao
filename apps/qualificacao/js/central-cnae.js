/* Navegação compartilhada: reaproveita os fluxos existentes sem duplicar regras de negócio. */
(() => {
 const ids={pesquisa:'qa-modal',compatibilidade:'modal-pesquisa-manual',gestao:'modal-catalogo-cnaes'};
 const allowed=()=>sessionStorage.getItem('cockpit_user_role')==='admin'||((sessionStorage.getItem('cockpit_user_coordenacao')||'').toUpperCase().includes('CGCF')&&sessionStorage.getItem('cockpit_user_responsavel')==='true');
 function install(tab){
   const modal=document.getElementById(ids[tab]);if(!modal||modal.querySelector('.qt-central-tabs'))return;
   const shell=modal.firstElementChild, nav=document.createElement('nav');nav.className='qt-central-tabs';nav.setAttribute('aria-label','Central de CNAEs');
   for(const [key,label] of [['pesquisa','Pesquisa'],['compatibilidade','Compatibilidade'],['gestao','Gestão']]){
     if(key==='gestao'&&!allowed())continue;
     const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-current',key===tab?'page':'false');b.onclick=()=>window.abrirCentralCnaes(key);nav.append(b);
   }
   shell.firstElementChild.after(nav);
 }
 let manualDraft='';
 window.abrirCentralCnaes=(tab='pesquisa',codes)=>{
   if(tab==='gestao'&&!allowed())return;
   if(!ids[tab])return;
   const manual=document.getElementById(ids.compatibilidade);
   if(manual&&!manual.classList.contains('hidden'))manualDraft=document.getElementById('input-cnaes-manuais').value;
   window.fecharPesquisaCentralCnae?.();
   manual?.classList.add('hidden');
   window.fecharModalCatalogoCnaes?.();
   if(tab==='pesquisa'){
     if(!window.abrirPesquisaCentralCnae){window.showError?.('Central de CNAEs','A pesquisa ainda não carregou. Tente novamente.');return;}
     window.abrirPesquisaCentralCnae();
   }else if(tab==='compatibilidade'){
     window.abrirModalPesquisaManual?.();
     document.getElementById('input-cnaes-manuais').value=codes?.join('\n')??manualDraft;
   }else window.abrirModalCatalogoCnaes?.();
   install(tab);
 };
 for(const tab of Object.keys(ids))install(tab);
 // O modal avançado é criado pelo módulo ES; também instala quando ele aparecer.
 const observer=new MutationObserver(()=>{for(const tab of Object.keys(ids))install(tab);});
 observer.observe(document.body,{childList:true});
})();
