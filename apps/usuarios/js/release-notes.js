(() => {
  const trigger=document.getElementById('gu-news-trigger');
  let news;
  window.GUReleaseNotes={check(){
    if(news)return;
    news=window.CockpitReleaseNotes.create({moduleId:'usuarios',version:'1.0.3',trigger,legacyKey:'cockpit_usuarios_last_seen_release'});
    trigger.addEventListener('click',news.open);void news.check();
  }};
})();
