/* Atualize id e items apenas quando houver novidades relevantes. */
(() => {
  'use strict';
  const release = {id:'1.0.2',version:'1.0.2',items:[
    'Interface adaptada ao celular: usuários e registros de auditoria em cartões.',
    'Formulários, modais e ações com melhor aproveitamento do espaço e rolagem.',
    'Central PDF disponível na gestão das permissões de acesso.',
    'Confirmação personalizada antes de limpar o armazenamento de uma conta.'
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
