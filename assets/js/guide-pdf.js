/* Cockpit Guide PDF — motor compartilhado, versão 1.0.0. */
(() => {
  'use strict';
  const CDN='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  let pending;
  const load=()=>{
    if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
    if(!pending)pending=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=CDN;script.async=true;
      const timeout=setTimeout(()=>fail('Tempo limite ao carregar o gerador PDF.'),20000);
      const fail=message=>{clearTimeout(timeout);script.remove();reject(Error(message));};
      script.onload=()=>{clearTimeout(timeout);if(window.jspdf?.jsPDF)resolve(window.jspdf.jsPDF);else fail('Gerador PDF indisponível.');};
      script.onerror=()=>fail('Não foi possível carregar o gerador PDF. Verifique a conexão.');
      document.head.append(script);
    }).catch(e=>{pending=null;throw e;});
    return pending;
  };
  const str=(s,max=2000)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const list=(a,max=40)=>Array.isArray(a)&&a.length<=max&&a.every(x=>str(x));
  function validate(g){
    if(!g||g.schema_version!==1||!str(g.app,120)||!str(g.version,30)||!str(g.objetivo)||!Array.isArray(g.secoes)||!g.secoes.length||g.secoes.length>50)throw Error('Guia inválido ou versão de schema incompatível.');
    for(const s of g.secoes)if(!s||!str(s.titulo,150)||(!s.texto&&!s.passos?.length)|| (s.texto!==undefined&&!str(s.texto))||(s.passos!==undefined&&!list(s.passos))||(s.dicas!==undefined&&!list(s.dicas))||(s.advertencias!==undefined&&!list(s.advertencias)))throw Error('Seção inválida no guia.');
    return g;
  }
  function build(JS,guide){
    const g=validate(guide), doc=new JS({orientation:'portrait',unit:'mm',format:'a4'});
    const W=210,H=297,M=17,B=275;let y=0;
    const navy=[25,49,85], teal=[13,118,110], gray=[52,65,83];
    const color=c=>doc.setTextColor(...c);
    const font=(size,bold=false,c=gray)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);color(c);};
    function page(first=false){
      if(!first)doc.addPage();
      doc.setFillColor(...navy);doc.rect(0,0,W,13,'F');
      font(10,true,[255,255,255]);doc.text('COCKPIT GESTÃO  |  GUIA DO USUÁRIO',M,8.5);
      y=24;
    }
    function ensure(h){if(y+h>B)page();}
    function paragraph(text,{size=11,bold=false,c=gray,indent=0,after=3}={}){
      font(size,bold,c);const lh=size*.43;
      const lines=doc.splitTextToSize(String(text),W-2*M-indent);
      for(const line of lines){ensure(lh);font(size,bold,c);doc.text(line,M+indent,y);y+=lh;}
      y+=after;
    }
    function note(label,text,warning){
      const c=warning?[146,64,14]:teal;
      font(10,false,c);
      const lines=doc.splitTextToSize(label+': '+text,W-2*M-10);
      for(const line of lines){ensure(6);doc.setFillColor(...(warning?[255,247,230]:[236,253,245]));doc.rect(M,y-4,W-2*M,6,'F');font(10,false,c);doc.text(line,M+5,y);y+=6;}
      y+=3;
    }
    page(true);
    paragraph('Guia de utilização',{size:24,bold:true,c:navy,after:4});
    paragraph(g.app,{size:17,bold:true,c:teal});
    paragraph('Versão '+g.version,{size:10,after:6});
    paragraph(g.objetivo,{after:7});
    g.secoes.forEach((s,i)=>{
      ensure(22);paragraph(String(i+1).padStart(2,'0')+'  '+s.titulo,{size:14,bold:true,c:navy,after:3});
      if(s.texto)paragraph(s.texto);
      (s.passos||[]).forEach((p,j)=>paragraph((j+1)+'. '+p,{indent:3,after:2}));
      (s.dicas||[]).forEach(d=>note('Dica',d,false));
      (s.advertencias||[]).forEach(d=>note('Atenção',d,true));
      y+=4;
    });
    const pages=doc.getNumberOfPages();
    const date=new Date().toLocaleDateString('pt-BR');
    for(let p=1;p<=pages;p++){doc.setPage(p);doc.setDrawColor(203,213,225);doc.line(M,282,W-M,282);font(8,false,gray);doc.text('Cockpit Gestão | v'+g.version+' | '+date,M,288);doc.text(p+' / '+pages,W-M,288,{align:'right'});}
    doc.setProperties({title:'Guia de utilização — '+g.app,author:'Cockpit Gestão',subject:'Guia do usuário'});
    return doc;
  }
  async function download(url,{expectedVersion}={}){
    const resolved=new URL(url,location.href);
    if(resolved.origin!==location.origin)throw Error('O guia deve estar na mesma origem do aplicativo.');
    const res=await fetch(resolved,{cache:'no-cache'});
    if(!res.ok)throw Error('Guia indisponível (HTTP '+res.status+').');
    const g=validate(await res.json());
    if(expectedVersion&&g.version!==expectedVersion)throw Error('Guia desatualizado. Atualize o aplicativo e tente novamente.');
    const JS=await load();
    const name=g.app.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'');
    build(JS,g).save('Guia-'+name+'-'+g.version.replace(/[^a-zA-Z0-9.-]/g,'')+'.pdf');
  }
  window.CockpitGuidePDF=Object.freeze({download,build,validate});
})();
