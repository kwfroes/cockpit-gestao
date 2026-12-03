/* Atualizações relevantes: altere o ID e a lista somente ao publicar novidades para o usuário. */
(() => {
  'use strict';
  const release = {
    id: '1.1.2',
    version: '1.1.2',
    items: [
      'Busca avançada de CNAEs agora acessível diretamente no Catálogo e na pesquisa manual: filtre por seção, divisão, grupo e classe.',
      'Ações do catálogo em uma única linha no celular, deixando mais espaço para os resultados.',
      'Agora você pode consultar as novidades da versão a qualquer momento.'
    ]
  };
  const introKey = 'qualificacao_welcome_hidden';
  const newsKey = 'qualificacao_last_seen_release';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key,value) => { try { localStorage.setItem(key,value); } catch {} };
  const el = id => document.getElementById(id);
  let showingIntro=false, showingNews=false, previousFocus=null, checked=false;
  function open(intro,news) {
    if(!intro && !news) return;
    const modal=el('welcomeModalQualificacao');
    if(modal.classList.contains('hidden')) previousFocus=document.activeElement;
    showingIntro=intro; showingNews=news;
    el('qt-welcome-intro').hidden=!intro;
    el('qt-welcome-preference').hidden=!intro;
    el('qt-welcome-news').hidden=!news;
    el('qt-news-version').textContent='Versão '+release.version;
    el('qt-news-items').replaceChildren(...release.items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
    modal.setAttribute('aria-labelledby',intro?'qt-welcome-title':'qt-news-title');
    el('qt-welcome-close').textContent=intro?'Entendi e Explorar':'Entendi';
    modal.classList.remove('hidden');
    el('qt-welcome-close').focus({preventScroll:true});
  }
  window.QualificacaoWelcome={check(){
    if(checked)return;checked=true;
    open(!read(introKey),release.items.length>0 && read(newsKey)!==release.id);
  }};
  window.openQualificacaoNews=()=>open(false,true);
  window.closeWelcomeModalQualificacao=()=>{
    if(showingIntro && el('dontShowAgainQualificacao').checked)write(introKey,'true');
    if(showingNews)write(newsKey,release.id);
    el('welcomeModalQualificacao').classList.add('hidden');
    if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});else el('qt-whats-new-trigger').focus({preventScroll:true});
  };
})();
