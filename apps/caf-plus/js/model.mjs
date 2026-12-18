export const MAX_LIMIT=20;
export const VERSION_PATTERN=/^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
export function accessValid(a){
 return !!a&&typeof a.habilitado==='boolean'&&typeof a.usuario_ativo==='boolean'&&Number.isInteger(a.limite_usos)&&a.limite_usos>=1&&a.limite_usos<=MAX_LIMIT&&Array.isArray(a.instalacoes);
}
export function portalValid(s){return !!s?.perfil&&typeof s.perfil.id==='string'&&typeof s.perfil.admin==='boolean'&&accessValid(s.acesso)&&typeof s.download_autorizado==='boolean'&&typeof s.autoativacao_utilizada==='boolean';}
export function canSelfIssue(s){
 const a=s?.acesso;
 return !!(accessValid(a)&&a.usuario_ativo&&a.habilitado&&!s.autoativacao_utilizada&&!a.instalacoes.length&&!a.codigo);
}
export function ownReason(s){
 const a=s?.acesso;
 if(!accessValid(a))return 'Acesso não confirmado.';
 if(!a.usuario_ativo||!a.habilitado)return 'Solicite a autorização ao administrador.';
 if(s.autoativacao_utilizada||a.instalacoes.length)return 'Ativação própria já utilizada ou existe instalação ativa. Novas instalações devem ser solicitadas ao administrador.';
 if(a.codigo)return s.codigo_recuperavel?'Seu código está disponível para consulta enquanto estiver válido.':'Já existe um código válido. Se não o tiver, solicite ajuda ao administrador ou aguarde expirar.';
 return 'Você pode gerar um código válido por 24 horas, com um único uso.';
}
export function releaseValid(r){
 return !!r&&VERSION_PATTERN.test(r.versao)&&r.arquivo==='CAF-Digital-Plus-'+r.versao+'.zip'&&Number.isSafeInteger(r.tamanho_bytes)&&r.tamanho_bytes>0&&r.tamanho_bytes<=52428800&&/^[a-f0-9]{64}$/.test(r.sha256);
}
export function safeDownload(d,expectedOrigin){
 if(!d||!/^CAF-Digital-Plus-\d{1,3}\.\d{1,3}\.\d{1,3}\.zip$/.test(d.arquivo)||typeof d.url!=='string')return null;
 try{
  const u=new URL(d.url);
  if(u.protocol!=='https:'||u.origin!==expectedOrigin||u.username||u.password||u.pathname!=='/storage/v1/object/sign/caf-plus-releases/'+d.arquivo||!u.searchParams.get('token'))return null;
  return u.href;
 }catch{return null;}
}
export function activationValid(s){return typeof s==='string'&&/^CAF-(?:[0-9A-F]{8}-){3}[0-9A-F]{8}$/.test(s);}
export function dirty(a,enabled,limit){return !!a&&(a.habilitado!==enabled||a.limite_usos!==limit);}
export function adminCanGenerate(a,changed){return accessValid(a)&&a.habilitado&&a.usuario_ativo&&!changed&&a.instalacoes.length<a.limite_usos;}

export function safeStoreUrl(value){
 try{const u=new URL(value);if(u.origin!=='https://chromewebstore.google.com'||u.username||u.password||!/^\/detail\/(?:[^/]+\/)?[a-p]{32}\/?$/.test(u.pathname))return null;return u.origin+u.pathname;}catch{return null;}
}

export const STORE_ID='ifppfngopgdfaecjlljhkejglapfokoi';
export const STORE_URL='https://chromewebstore.google.com/detail/caf-digital-plus/'+STORE_ID;
export function chromeVersion(v){return typeof v==='string'&&/^\d{1,5}(\.\d{1,5}){1,3}$/.test(v)?v:null;}
export function compareVersions(a,b){
 if(!chromeVersion(a)||!chromeVersion(b))return null;
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<4;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d);}return 0;
}
export function officialStoreUrl(v){
 const url=safeStoreUrl(v);return url&&url.replace(/\/$/,'').endsWith('/'+STORE_ID)?url:null;
}
// ID da instalação descompactada do ambiente de homologação, apenas em loopback.
export const DEV_EXTENSION_ID='fphcmdfalllgipjfeaaaipiflabmgehn';
function queryVersion(runtime,id,timeout){

 return new Promise(resolve=>{
  if(!runtime?.sendMessage){resolve(null);return;}
  let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(timer);resolve(chromeVersion(v));};
  const timer=setTimeout(()=>finish(null),timeout);
  try{runtime.sendMessage(id,{type:'cafplus-version'},r=>{if(runtime.lastError){finish(null);return;}finish(r?.version);});}catch{finish(null);}
 });
}

export async function detectLocalVersion(runtime=globalThis.chrome?.runtime,timeout=1800,origin=globalThis.location?.origin){
 const stable=await queryVersion(runtime,STORE_ID,timeout);
 if(stable)return stable;
 if(typeof origin==='string'&&/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)){
  return queryVersion(runtime,DEV_EXTENSION_ID,timeout);
 }
 return null;
}
