/* Gerenciamento do CAF Plus. Estado independente do salvamento geral do perfil.
 * Nunca guarda código de ativação em storage, log ou URL. */
const byId=id=>document.getElementById('cafPlusAccess'+id);
const panel=byId('Panel'),modal=document.getElementById('editModal');
let id=null,epoch=0,state=null,busy=false;
const messages={
 NAO_AUTORIZADO:'Somente administradores ativos podem gerir o CAF Plus.',
 ORIGEM_NAO_AUTORIZADA:'Origem do Cockpit não autorizada na função.',
 USUARIO_INATIVO:'Ative o usuário antes de liberar o CAF Plus.',
 SEM_AUTORIZACAO:'Salve a autorização antes de gerar códigos.',
 LIMITE_INVALIDO:'Informe um número inteiro entre 1 e 20.',
 LIMITE_MENOR_QUE_ATIVAS:'Revogue as instalações excedentes antes de reduzir o limite.',
 SEM_VAGAS:'Todas as vagas estão ocupadas. Revogue uma instalação ou aumente o limite.',
 INSTALACAO_INEXISTENTE:'Instalação já revogada. Reabra o modal.',
 SERVICO_INDISPONIVEL:'Integração indisponível. Verifique o SQL e as Edge Functions.',
 PEDIDO_INVALIDO:'Pedido inválido. Verifique os campos.'
};
function message(s){byId('Message').textContent=s;}
function clearCode(){byId('Code').value='';byId('CodeWrap').hidden=true;}
const date=s=>s?new Date(s).toLocaleString('pt-BR'):'—';
function readLimit(){const field=byId('Limit');return field.value.trim()?Number(field.value):NaN;}
function dirty(){return !!state&&(state.habilitado!==byId('Enabled').checked||state.limite_usos!==readLimit());}
function clear(){epoch++;id=null;state=null;busy=false;clearCode();byId('Devices').replaceChildren();message('');}
function render(reset=false){
  const loaded=!!state;
  if(loaded&&reset){byId('Enabled').checked=state.habilitado;byId('Limit').value=String(state.limite_usos);}
  if(!loaded){byId('Enabled').checked=false;byId('Limit').value='1';}
  const changed=dirty(),n=state?.instalacoes?.length||0,slots=Math.max(0,(state?.limite_usos||1)-n),code=state?.codigo;
  byId('State').textContent=!loaded?(busy?'Carregando…':'Indisponível'):!state.usuario_ativo?'Usuário inativo':state.habilitado?'Autorizado':'Não autorizado';
  byId('Enabled').disabled=busy||!loaded||(!state.usuario_ativo&&!state.habilitado);
  byId('Limit').disabled=busy||!loaded;
  byId('Save').disabled=busy||!loaded||!changed;
  byId('Generate').disabled=busy||!loaded||changed||!state.habilitado||!state.usuario_ativo||slots===0;
  byId('CancelCode').disabled=busy||!loaded||!code;
  byId('Usage').textContent=loaded?n+' de '+state.limite_usos+' instalação(ões) ativa(s) · '+slots+' vaga(s).':'';
  byId('CodeInfo').textContent=code?'Código: '+code.usos+' de '+code.max_usos+' usos consumidos · expira em '+date(code.expira_em):loaded?'Nenhum código válido com saldo.':'';
  const devices=byId('Devices');devices.replaceChildren();
  if(loaded){
    const title=document.createElement('p');title.className='font-semibold';title.textContent='Instalações ativas';devices.append(title);
    for(const d of state.instalacoes||[]){
      const row=document.createElement('div');row.className='flex items-center justify-between gap-2 rounded border border-slate-200 dark:border-slate-700 p-2';
      const info=document.createElement('div');info.className='min-w-0';
      const name=document.createElement('p');name.className='font-medium break-words';name.textContent=d.rotulo;
      const timestamp=document.createElement('p');timestamp.textContent='Último acesso: '+date(d.ultimo_acesso);info.append(name,timestamp);
      const btn=document.createElement('button');btn.type='button';btn.className='text-red-600 dark:text-red-300 font-medium shrink-0 disabled:opacity-50';btn.textContent='Revogar';btn.disabled=busy;
      btn.onclick=()=>ask('Revogar esta instalação? Ela perderá acesso e liberará uma vaga.',()=>run('revogar_instalacao',{instalacao_id:d.id}));
      row.append(info,btn);devices.append(row);
    }
  }
}
async function request(acao,extra,target){
 const client=window.supabaseClient;
 if(!client) throw Object.assign(new Error('SERVICO_INDISPONIVEL'),{key:'SERVICO_INDISPONIVEL'});
 const {data,error}=await client.functions.invoke('caf-plus-admin',{body:{acao,usuario_id:target,...extra}});
 if(error){
   let key='SERVICO_INDISPONIVEL';
   try{key=(await error.context?.json())?.erro||key;}catch{}
   throw Object.assign(new Error(key),{key});
 }
 if(!data||data.erro) throw Object.assign(new Error('Erro'),{key:data?.erro||'SERVICO_INDISPONIVEL'});
 if(!Number.isInteger(data.limite_usos)||data.limite_usos<1||data.limite_usos>20||!Array.isArray(data.instalacoes)) throw new Error('Resposta inválida');
 return data;
}
async function run(acao,extra={}){
 if(!id||busy)return;
 const stamp=epoch,target=id;busy=true;message('');if(acao!=='estado')clearCode();render();
 try{
   const data=await request(acao,extra,target);
   if(stamp!==epoch||target!==id||modal.classList.contains('hidden'))return;
   const {codigo_ativacao,...next}=data;state=next;render(true);
   if(codigo_ativacao&&acao==='gerar'){byId('Code').value=codigo_ativacao;byId('CodeWrap').hidden=false;message('Código gerado. Copie e entregue somente ao usuário autorizado.');}
   else if(acao!=='estado')message('Alteração realizada.');
 }catch(e){if(stamp===epoch){message(messages[e.key]||'Não foi possível realizar a operação. Reabra o modal para atualizar.');}}
 finally{if(stamp===epoch){busy=false;render();}}
}
function ask(text,action){
 const dialog=document.createElement('dialog');dialog.className='max-w-sm w-[90%] rounded-lg p-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-white backdrop:bg-black/50';
 const msg=document.createElement('p');msg.className='mb-4 text-sm';msg.textContent=text;
 const buttons=document.createElement('div');buttons.className='flex gap-2 justify-end';
 const cancel=document.createElement('button'),ok=document.createElement('button');
 cancel.type=ok.type='button';cancel.textContent='Cancelar';ok.textContent='Confirmar';
 cancel.className='rounded px-3 py-2 bg-slate-200 dark:bg-slate-700';ok.className='rounded px-3 py-2 bg-blue-600 text-white';
 const stamp=epoch;cancel.onclick=()=>dialog.close();ok.onclick=()=>{dialog.close();if(stamp===epoch&&id&&!busy)action();};
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});buttons.append(cancel,ok);dialog.append(msg,buttons);document.body.append(dialog);
 try{dialog.showModal();cancel.focus();}catch{dialog.remove();message('Não foi possível abrir a confirmação.');}
}
if(panel&&modal){
 byId('Enabled').onchange=()=>render();
 byId('Limit').oninput=()=>render();
 byId('Save').onclick=()=>{
   if(!state||busy)return;
   const value=readLimit(),enabled=byId('Enabled').checked;
   if(!Number.isInteger(value)||value<1||value>20){message(messages.LIMITE_INVALIDO);return;}
   const action=()=>run('configurar',{habilitado:enabled,limite_usos:value});
   if(!enabled&&state.habilitado)ask('Bloquear o CAF Plus? Todos os códigos e instalações desse usuário serão revogados.',action);
   else if(state.codigo && value!==state.limite_usos)ask('Alterar o limite invalida o código anterior. Gere outro para as vagas restantes.',action);
   else action();
 };
 byId('Generate').onclick=()=>state?.codigo?ask('Gerar outro código invalida o anterior, sem desconectar as instalações ativas.',()=>run('gerar')):run('gerar');
 byId('CancelCode').onclick=()=>ask('Invalidar o código restante? Instalações já ativadas continuarão válidas.',()=>run('revogar_codigo'));
 byId('Copy').onclick=async()=>{const code=byId('Code').value;if(!code)return;try{await navigator.clipboard.writeText(code);message('Código copiado.');}catch{byId('Code').select();message('Selecione e copie o código manualmente.');}};
 new MutationObserver(()=>{if(modal.classList.contains('hidden'))clear();}).observe(modal,{attributes:true,attributeFilter:['class']});
}
export function openCafPlusAccess(userId){
 if(!panel||!modal)return;
 clear();id=userId;render();run('estado');
}
