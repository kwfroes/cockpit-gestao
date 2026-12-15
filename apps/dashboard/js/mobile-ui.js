/* UI only. No access to records, auth, queries or KPI calculations. */
(() => {
  const mobile=matchMedia('(max-width:850px)');
  const filters=document.getElementById('filters'),toggle=document.getElementById('mobile-filter-toggle');
  toggle.addEventListener('click',()=>{
    const open=filters.classList.toggle('mobile-filters-open');
    toggle.setAttribute('aria-expanded',String(open));
    toggle.innerHTML=open?'Recolher <span aria-hidden="true">⌃</span>':'Filtros <span aria-hidden="true">⌄</span>';
  });
  const slider=document.getElementById('kpisSlider'),prev=document.getElementById('btnKpisPrev'),next=document.getElementById('btnKpisNext'),label=document.getElementById('mobile-kpi-page');
  const page=()=>{label.textContent='Indicadores · '+(prev.classList.contains('hidden')?1:next.classList.contains('hidden')?3:2)+' de 3';};
  const observer=new MutationObserver(page);
  for(const el of [prev,next])observer.observe(el,{attributes:true,attributeFilter:['class']});
  page();
  let start;
  slider.addEventListener('touchstart',e=>{if(mobile.matches&&e.touches.length===1)start=[e.touches[0].clientX,e.touches[0].clientY];},{passive:true});
  slider.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  slider.addEventListener('touchend',e=>{
    if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start[0],dy=t.clientY-start[1];start=null;
    if(!mobile.matches||Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.5)return;
    const btn=dx<0?next:prev;if(!btn.classList.contains('hidden'))btn.click();
  },{passive:true});
  const dashboard=document.getElementById('dashboardScreen');
  function help(e){
    if(!mobile.matches)return;
    const target=e.target.closest('.tooltip-container');if(!target)return;
    const text=target.querySelector('.tooltip-text');if(!text)return;
    e.preventDefault();
    const dialog=document.createElement('dialog');dialog.className='dashboard-help-dialog';
    const title=document.createElement('h3');title.textContent='Como interpretar';title.style.fontWeight='bold';
    const content=document.createElement('p');content.textContent=text.innerText||text.textContent;
    const close=document.createElement('button');close.type='button';close.textContent='Entendi';close.onclick=()=>dialog.close();
    dialog.append(title,content,close);document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  }
  dashboard.addEventListener('click',help);
})();
