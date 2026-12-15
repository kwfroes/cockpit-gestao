/* Adapter to the shared Cockpit confirmation dialog. Status messages are scoped
   to this iframe; no business rules or network operations here. */
(() => {
 let pending=false;
 function notify(message,type='info'){
   let area=document.getElementById('dashboard-toasts');
   if(!area){area=document.createElement('div');area.id='dashboard-toasts';area.setAttribute('aria-live','polite');document.body.append(area);}
   const item=document.createElement('div');item.className='dashboard-toast dashboard-toast-'+type;
   if(type==='error')item.setAttribute('role','alert');
   const text=document.createElement('span');text.textContent=String(message);
   const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Dispensar mensagem');
   close.onclick=()=>item.remove();item.append(text,close);area.append(item);
   while(area.children.length>4)area.firstElementChild.remove();
   setTimeout(()=>item.remove(),type==='error'?10000:6500);
 }
 async function ask(message){
   if(pending)return false;
   if(!window.CockpitDialogs?.ask){notify('Confirmação indisponível. Recarregue a página antes de continuar.','error');return false;}
   pending=true;
   try{return (await window.CockpitDialogs.ask(String(message),'Confirmação','Continuar','Cancelar'))===true;}
   catch(error){console.error('Falha na confirmação',error);notify('Não foi possível confirmar a operação.','error');return false;}
   finally{pending=false;}
 }
 window.DashboardFeedback={notify,ask};
})();
