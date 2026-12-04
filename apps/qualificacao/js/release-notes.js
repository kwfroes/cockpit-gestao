(() => {
  const el=id=>document.getElementById(id);
  const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
  let news,checked=false,previousFocus;
  function getNews(){return news??=window.CockpitReleaseNotes.create({moduleId:'qualificacao',version:'1.2.4',trigger:'qt-whats-new-trigger',legacyKey:'qualificacao_last_seen_release'});}
  window.QualificacaoWelcome={check(){
    if(checked)return;checked=true;
    if(!read('qualificacao_welcome_hidden')){
      previousFocus=document.activeElement;
      el('qt-welcome-intro').hidden=false;el('qt-welcome-preference').hidden=false;
      el('welcomeModalQualificacao').classList.remove('hidden');el('qt-welcome-close').focus({preventScroll:true});
    }else void getNews().check();
  }};
  window.openQualificacaoNews=()=>void getNews().open();
  window.closeWelcomeModalQualificacao=()=>{
    if(el('dontShowAgainQualificacao').checked)try{localStorage.setItem('qualificacao_welcome_hidden','true')}catch{}
    el('welcomeModalQualificacao').classList.add('hidden');
    if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
    void getNews().check();
  };
})();
