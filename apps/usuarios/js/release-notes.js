/* Atualize id e items apenas quando houver novidades relevantes. */
(() => {
  'use strict';
  const release = {id:'1.0.3',version:'1.0.3',items:[
    'Interface adaptada ao celular: usuários e registros de auditoria em cartões.',
    'Formulários, modais e ações com melhor aproveitamento do espaço e rolagem.',
    'Central PDF disponível na gestão das permissões de acesso.',
    'Confirmação personalizada antes de limpar o armazenamento de uma conta.',
    'Guia de utilização em PDF disponível nesta tela.'
  ]};
  const key='cockpit_usuarios_last_seen_release';
  const dialog=document.getElementById('gu-news');
  const trigger=document.getElementById('gu-news-trigger');
  let checked=false, focusBefore=null;
  function open(){
    if(dialog.open)return;
    focusBefore=document.activeElement;
    document.getElementById('gu-news-version').textContent='Versão '+release.version;
    document.getElementById('gu-news-items').replaceChildren(...release.items.map(item=>{
      const li=document.createElement('li');li.textContent=item;return li;
    }));
    dialog.showModal();
  }
  trigger.addEventListener('click',open);
  const download=document.getElementById('gu-guide-download');
  const status=document.getElementById('gu-guide-status');
  download.addEventListener('click',async()=>{
    download.disabled=true;status.textContent='Gerando guia…';
    try{
      if(!window.CockpitGuidePDF)throw Error('Motor de guias indisponível.');
      await window.CockpitGuidePDF.download('data/guia.json?v='+release.version,{expectedVersion:release.version});
      status.textContent='Guia gerado.';
    }catch(e){status.textContent=e.message||'Não foi possível gerar o guia.';}
    finally{download.disabled=false;}
  });
  dialog.addEventListener('close',()=>{
    try{localStorage.setItem(key,release.id);}catch{}
    if(focusBefore?.isConnected && focusBefore!==document.body)focusBefore.focus({preventScroll:true});
    else trigger.focus({preventScroll:true});
  });
  window.GUReleaseNotes={check(){
    if(checked)return;checked=true;
    let last=null;try{last=localStorage.getItem(key);}catch{}
    if(release.items.length && last!==release.id)open();
  }};
})();
