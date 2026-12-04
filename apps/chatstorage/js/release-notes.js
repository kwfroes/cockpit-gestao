(() => {
  let news;
  window.CockpitDriveNews={ready(){
    if(news)return;
    const trigger=document.getElementById('drive-news-open');
    news=window.CockpitReleaseNotes.create({moduleId:'chatstorage',version:'1.0.0',trigger,legacyKey:'cockpit.drive.news.1.0.0',legacyValue:'1'});
    trigger.hidden=false;trigger.addEventListener('click',news.open);void news.check();
  }};
})();
