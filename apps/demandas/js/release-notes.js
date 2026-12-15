(() => {
 let news;
 window.DemandasNews={ready(){
  if(news||!window.CockpitReleaseNotes)return;
  const trigger=document.getElementById('demandas-news');
  news=window.CockpitReleaseNotes.create({moduleId:'demandas',version:'1.0.0',trigger});
  trigger.hidden=false;trigger.addEventListener('click',news.open);void news.check();
 }};
})();
