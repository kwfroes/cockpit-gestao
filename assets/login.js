document.addEventListener("DOMContentLoaded", () => {
const supabase=window.supabaseClient;
const loginForm=document.getElementById("loginForm");
const passwordInput=document.getElementById("passwordInput");
const btn=loginForm.querySelector('[type=submit]');
const S=window.CockpitSession;
const config=window.CockpitLoginConfig || {};
const siteKey=String(config.turnstileSiteKey || '').trim();
const captchaBox=document.getElementById('captchaBox');
const captchaInput=document.getElementById('captchaInput');
const remember=document.getElementById('rememberMe');
const toggle=document.getElementById('togglePassword');
toggle.addEventListener('click',()=>{
  const visible=passwordInput.type==='password';
  passwordInput.type=visible?'text':'password';
  toggle.setAttribute('aria-pressed',String(visible));
  toggle.setAttribute('aria-label',visible?'Ocultar senha':'Mostrar senha');
  document.getElementById('eyeSlash').toggleAttribute('hidden',!visible);
});
const failuresKey='cockpit_login_failures';
const failures=()=>Number(sessionStorage.getItem(failuresKey)||0);
let widgetId=null, captchaToken='', submitting=false;
function localChallenge() {
  if(siteKey || failures() < (config.captchaAfterFailures || 3)) return;
  captchaBox.hidden=false; captchaInput.disabled=false; captchaInput.required=true;
  captchaInput.value=''; generateCaptcha();
}
let captchaTimer=null, captchaAttempt=0, captchaScript=null, captchaRetry=null;
const captchaStatus=()=>document.getElementById('turnstileStatus');
function captchaMessage(message, retry=false){
  captchaStatus().textContent=message;
  if(captchaRetry)captchaRetry.hidden=!retry;
  btn.disabled=submitting || (!!siteKey && !captchaToken);
}
function captchaFail(message){
  clearTimeout(captchaTimer);captchaToken='';
  captchaMessage(message,true);
}
function initWidget(){
  if(!siteKey)return;
  const attempt=++captchaAttempt;
  clearTimeout(captchaTimer);
  captchaToken='';
  const box=document.getElementById('turnstileBox');
  box.hidden=false;
  if(!captchaRetry){
    captchaRetry=document.createElement('button');
    captchaRetry.type='button';captchaRetry.textContent='Reiniciar verificação';
    captchaRetry.className='text-xs font-semibold text-blue-500 underline mt-2 py-2';
    captchaRetry.addEventListener('click',initWidget);box.append(captchaRetry);
  }
  captchaMessage('Verificando segurança…');
  if(widgetId!==null && window.turnstile){
    try{window.turnstile.remove(widgetId);}catch{}
    widgetId=null;
  }
  document.getElementById('turnstileWidget').replaceChildren();
  captchaTimer=setTimeout(()=>{
    if(attempt===captchaAttempt && !captchaToken)captchaFail('A verificação demorou demais. Reinicie ou confira a conexão e o bloqueador de conteúdo.');
  },30000);
  const render=()=>{
    if(attempt!==captchaAttempt)return;
    try{
      window.turnstile.ready(()=>{
        if(attempt!==captchaAttempt)return;
        try{
          widgetId=window.turnstile.render('#turnstileWidget',{
            sitekey:siteKey,theme:'auto',appearance:'always',size:document.getElementById('turnstileWidget').clientWidth<300?'compact':'normal',
            callback(token){if(attempt!==captchaAttempt)return;clearTimeout(captchaTimer);captchaToken=token;captchaMessage('Verificação concluída.');},
            'expired-callback'(){if(attempt===captchaAttempt)captchaFail('Verificação expirada. Reinicie a verificação.');},
            'timeout-callback'(){if(attempt===captchaAttempt)captchaFail('Tempo limite atingido. Reinicie a verificação.');},
            'unsupported-callback'(){if(attempt===captchaAttempt)captchaFail('Navegador não compatível com a verificação.');},
            'error-callback'(code){if(attempt===captchaAttempt)captchaFail('Falha na verificação Cloudflare: '+String(code||'sem código')+'.');return true;}
          });
        }catch(e){if(attempt===captchaAttempt)captchaFail('Erro ao iniciar Turnstile: '+e.message);}
      });
    }catch(e){captchaFail('Erro ao carregar Turnstile: '+e.message);}
  };
  if(window.turnstile){render();return;}
  if(captchaScript)captchaScript.remove();
  captchaScript=document.createElement('script');
  captchaScript.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  captchaScript.async=true;
  captchaScript.onload=()=>{if(attempt===captchaAttempt)render();};
  captchaScript.onerror=()=>{if(attempt===captchaAttempt)captchaFail('Não foi possível carregar challenges.cloudflare.com. Confira o bloqueio de conteúdo.');};
  document.head.append(captchaScript);
}
function resetWidget(){if(siteKey)initWidget();}

let currentCaptcha = "";
let isGenerating = false; // Trava para evitar cliques múltiplos seguidos

async function generateCaptcha() {
    if (isGenerating) return;
    isGenerating = true;
    currentCaptcha = "";

    const canvas = document.getElementById('captchaCanvas');
    if (!canvas) { isGenerating = false; return; }
    const ctx = canvas.getContext('2d');

    // 1. Efeito visual de "Carregando"
    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "12px Inter";
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "center";
    ctx.fillText("Gerando...", canvas.width / 2, canvas.height / 2 + 5);

    // 2. Delay Aleatório (1 a 3 segundos)
    const delay = Math.floor(Math.random() * (3000 - 1000 + 1)) + 1000;
    await new Promise(resolve => setTimeout(resolve, delay));

    // 3. Lógica de Geração do Código
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    currentCaptcha = "";
    for (let i = 0; i < 5; i++) {
        currentCaptcha += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    // 4. Limpar e desenhar fundo final
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 5. RUÍDO PESADO (Antes do texto)
    // Linhas aleatórias coloridas
    for (let i = 0; i < 15; i++) {
        ctx.strokeStyle = `rgba(${Math.random() * 150}, ${Math.random() * 150}, ${Math.random() * 150}, ${0.2 + Math.random() * 0.3})`;
        ctx.lineWidth = 0.5 + Math.random() * 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
        ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
        ctx.stroke();
    }

    // Pontos de interferência (Granulação)
    for (let i = 0; i < 60; i++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.2})`;
        ctx.beginPath();
        ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 0.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // 6. Desenhar Texto
    ctx.font = "bold 24px 'Inter', sans-serif";
    ctx.textAlign = "start"; // Reseta o alinhamento
    
    for (let i = 0; i < currentCaptcha.length; i++) {
        const x = 15 + (i * 20);
        const y = 25 + (Math.random() * 6 - 3);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((Math.random() * 24 - 12) * Math.PI / 180); // Rotação mais agressiva
        ctx.fillStyle = `rgb(${Math.random() * 50}, ${Math.random() * 50}, ${100 + Math.random() * 100})`; // Tons de azul/escuro variados
        ctx.fillText(currentCaptcha[i], 0, 0);
        ctx.restore();
    }

    // 7. Ruído Final (Uma linha que cruza o texto)
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, Math.random() * canvas.height);
    ctx.bezierCurveTo(
        canvas.width / 3, Math.random() * canvas.height,
        (2 * canvas.width) / 3, Math.random() * canvas.height,
        canvas.width, Math.random() * canvas.height
    );
    ctx.stroke();

    isGenerating = false;
}
  window.generateCaptcha = generateCaptcha; // Expõe para o clique no ícone


  const errorModal = document.getElementById("errorModal");
  const errorContent = document.getElementById("errorModalContent");
  const errorMessageText = document.getElementById("errorMessageText");
  const btnCloseError = document.getElementById("btnCloseError");

  function showError(msg) {
    // Atualiza o texto
    if (errorMessageText) errorMessageText.textContent = msg;

    // Mostra o Modal
    if (errorModal) {
      errorModal.classList.remove("hidden");
      // Pequeno delay para a animação suave
      setTimeout(() => {
        errorModal.classList.remove("opacity-0");
        if (errorContent) {
          errorContent.classList.remove("scale-95", "opacity-0");
          errorContent.classList.add("scale-100", "opacity-100");
        }
      }, 10);
    } else {
      // Fallback caso esqueça de colocar o HTML
      void CockpitDialogs.info(msg);
    }

    // Vibração no celular
    if (navigator.vibrate) navigator.vibrate(200);
  }

  function hideErrorModal() {
    if (!errorModal) return;

    // Animação de saída
    errorModal.classList.add("opacity-0");
    if (errorContent) {
      errorContent.classList.remove("scale-100", "opacity-100");
      errorContent.classList.add("scale-95", "opacity-0");
    }

    setTimeout(() => {
      errorModal.classList.add("hidden");

      // Limpa e foca na senha para tentar de novo rápido
      if (passwordInput) {
        passwordInput.value = "";
        passwordInput.focus();
      }
    }, 300);
  }

  // --- Event Listeners do Erro ---
  if (btnCloseError) {
    btnCloseError.addEventListener("click", (e) => {
      e.preventDefault();
      hideErrorModal();
    });
  }

  // Fecha clicando fora da caixa branca
  if (errorModal) {
    errorModal.addEventListener("click", (e) => {
      if (e.target === errorModal) hideErrorModal();
    });
  }

  // Fecha apertando ESC
  window.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      errorModal &&
      !errorModal.classList.contains("hidden")
    ) {
      hideErrorModal();
    }
  });

  const successModal = document.getElementById("successModal");
  const successContent = document.getElementById("successModalContent");
  const successTitle = document.getElementById("successTitle");
  const successMessage = document.getElementById("successMessage");
  const btnCloseSuccess = document.getElementById("btnCloseSuccess");

  function showSuccess(title, msg) {
    if (successTitle) successTitle.textContent = title;
    if (successMessage) successMessage.textContent = msg;

    if (successModal) {
      successModal.classList.remove("hidden");
      setTimeout(() => {
        successModal.classList.remove("opacity-0");
        if (successContent) {
          successContent.classList.remove("scale-95", "opacity-0");
          successContent.classList.add("scale-100", "opacity-100");
        }
      }, 10);
    } else {
      void CockpitDialogs.info(msg); // Fallback
    }
    if (navigator.vibrate) navigator.vibrate([50, 50, 50]);
  }

  function hideSuccessModal() {
    if (!successModal) return;
    successModal.classList.add("opacity-0");
    if (successContent) {
      successContent.classList.remove("scale-100", "opacity-100");
      successContent.classList.add("scale-95", "opacity-0");
    }
    setTimeout(() => {
      successModal.classList.add("hidden");
    }, 300);
  }

  if (btnCloseSuccess) {
    btnCloseSuccess.addEventListener("click", (e) => {
      e.preventDefault();
      hideSuccessModal();
    });
  }

  // --- Funções de Solicitação ---
  window.openRegisterModal = () =>
    document.getElementById("registerModal").classList.remove("hidden");

  // Função para Abrir Modal de Senha
  window.openResetModal = () => {
    const modal = document.getElementById("resetModal");
    const userField = document.getElementById("resUser");
    const emailField = document.getElementById("resEmail");

    // Tenta pegar os dados salvos na sessão
    const savedLogin = sessionStorage.getItem("cockpit_user_login");
    const savedEmail = sessionStorage.getItem("cockpit_user_email");

    // Se existirem (usuário logado), preenche os campos
    if (savedLogin && userField) userField.value = savedLogin;
    if (savedEmail && savedEmail !== "Sem e-mail" && emailField)
      emailField.value = savedEmail;

    // Abre o modal
    modal.classList.remove("hidden");
  };

  function closeRequestModals() {
    document.getElementById("registerModal").classList.add("hidden");
    document.getElementById("resetModal").classList.add("hidden");
  }

  function downloadRequest(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

// 1. Form CADASTRO (ATUALIZADO: Vai direto para a tabela pedidos_acesso)
  const regForm = document.getElementById("registerForm");
  if (regForm) {
    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      
      const btn = document.getElementById("btnSubmitRegister");
      const name = document.getElementById("regName").value.trim();
      const email = document.getElementById("regEmail").value.trim().toLowerCase();

      btn.textContent = "Enviando...";
      btn.disabled = true;

      try {
        // Envia o Nome e o E-mail para a tabela de quarentena no Supabase
        const { error } = await supabase
          .from('pedidos_acesso')
          .insert([{ nome: name, email: email }]);

        if (error) {
          // Verifica se o erro é de e-mail duplicado (já solicitou antes)
          if (error.code === '23505') {
            throw new Error("Já existe uma solicitação pendente ou cadastro para este e-mail.");
          }
          throw error;
        }

        closeRequestModals();
        showSuccess(
          "Solicitação Enviada!",
          "Seus dados foram enviados com sucesso.\n\nAguarde o administrador aprovar seu acesso. Você será avisado quando estiver liberado."
        );
        regForm.reset();

      } catch (err) {
        console.error("Erro ao solicitar acesso:", err);
        showError(err.message || "Erro ao enviar solicitação. Tente novamente.");
      } finally {
        btn.textContent = "Enviar Solicitação";
        btn.disabled = false;
      }
    });
  }

  // 2. Form RESET SENHA (VIA EDGE FUNCTION DE GERAÇÃO)
  const resForm = document.getElementById("resetForm");
  if (resForm) {
    resForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      
      const email = document.getElementById("resEmail").value.trim().toLowerCase();
      const btn = document.getElementById("btnSubmitReset");

      btn.textContent = "Enviando...";
      btn.disabled = true;

      try {
        // Dispara a requisição para a Edge Function
        const { data, error } = await supabase.functions.invoke('gerenciar-usuarios', {
            body: { acao: 'recuperar_senha', email: email }
        });

        // Se o back-end retornar erro (ex: e-mail não encontrado na base)
        if (error) throw error;

        closeRequestModals();
        showSuccess(
          "Senha Enviada!",
          "Verifique a caixa de entrada do seu e-mail. Uma nova senha temporária foi gerada."
        );
        resForm.reset();
        
      } catch (err) {
        console.error("Erro na recuperação:", err);
        // Tenta capturar a mensagem limpa enviada pela Edge Function
        let msgErro = "Não foi possível recuperar a senha.";
        if (err instanceof Error) msgErro = err.message;
        
        showError(msgErro);
      } finally {
        btn.textContent = "Enviar Nova Senha";
        btn.disabled = false;
      }
    });
   }

  window.registrarLog = async function(acao, detalhes = {}, appOrigem = 'COCKPIT_PAI') {
      try {
          // Tenta pegar quem está logado pela sessão atual
          const nome = sessionStorage.getItem("cockpit_user_realname") || "Usuário Desconhecido";
          const email = sessionStorage.getItem("cockpit_user_email") || "Email Desconhecido";

          const { error } = await supabase
              .from('sistema_logs')
              .insert([{
                  usuario_nome: nome,
                  usuario_email: email,
                  acao: acao,
                  app_origem: appOrigem,
                  detalhes: detalhes
              }]);

          if (error) console.error("Erro ao registrar log silencioso:", error);
      } catch (err) {
          console.error("Falha na função de log:", err);
      }
  };


async function enter(loggedIn=false) {
  const ctx=await S.read();
  if (!ctx) { S.clear(); return false; }
  if (ctx.profile.status==='inativo') {
    await supabase.auth.signOut(); S.clear();
    showError('Acesso Bloqueado: Este usuário foi inativado pelo Administrador.');
    return false;
  }
  S.populate(ctx);
  if(loggedIn) await window.registrarLog('LOGIN_SUCESSO',{metodo:'senha',role:ctx.profile.role});
  if(ctx.profile.precisa_trocar_senha) {
    sessionStorage.removeItem('cockpit_auth_token');
    document.getElementById('forcedPasswordModal').classList.remove('hidden');
    return true;
  }
  S.go('cockpit.html'); return true;
}
loginForm.addEventListener('submit', async e=>{
  e.preventDefault();
  if(!captchaBox.hidden && (isGenerating || !currentCaptcha || captchaInput.value.trim().toUpperCase()!==currentCaptcha)) { showError('Código de verificação incorreto.'); generateCaptcha(); return; }
  if(submitting)return;
  if(siteKey && !captchaToken){captchaMessage('Aguarde ou reinicie a verificação de segurança.',true);return;}
  submitting=true; btn.disabled=true; btn.textContent='Autenticando...';
  try {
    const email=document.getElementById('userInput').value.trim().toLowerCase();
    window.CockpitAuthPersistence.setRemember(remember.checked);
    const credentials={email,password:passwordInput.value};
    if(siteKey)credentials.options={captchaToken};
    const {error}=await supabase.auth.signInWithPassword(credentials);
    if(error) {
      try { await supabase.from('sistema_logs').insert([{usuario_nome:'Tentativa de Acesso',usuario_email:email,acao:'LOGIN_FALHO',app_origem:'COCKPIT_PAI',detalhes:{erro:error.message}}]); } catch {}
      sessionStorage.setItem(failuresKey,String(failures()+1));
      showError(error.code==='captcha_failed'?'Falha na validação do CAPTCHA pelo Supabase. Tente novamente.':'Credenciais inválidas ou usuário não encontrado.'); localChallenge(); return;
    }
    sessionStorage.removeItem(failuresKey);
    if(!await enter(true)) localChallenge();
  } catch(err) { S.clear(); showError('Não foi possível validar seu acesso. Tente novamente.'); localChallenge(); }
  finally { submitting=false; resetWidget(); btn.disabled=!!siteKey&&!captchaToken; btn.textContent='Entrar no Sistema'; }
});
window.cancelForcedLogin=async()=>{ await supabase.auth.signOut(); S.clear(); location.reload(); };
document.getElementById('forcedPasswordForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const pass=document.getElementById('forcedNewPass').value.trim();
 const confirm=document.getElementById('forcedConfirmPass').value.trim();
 if(pass!==confirm){showError('As senhas digitadas não coincidem.');return;}
 const b=document.getElementById('btnSubmitForcedPass'); b.disabled=true;b.textContent='Salvando...';
 try {
   const ctx=await S.read(); if(!ctx || ctx.profile.status==='inativo') throw Error('Sessão inválida.');
   const {error}=await supabase.auth.updateUser({password:pass}); if(error)throw error;
   const {error:pe}=await supabase.from('profiles').update({precisa_trocar_senha:false}).eq('id',ctx.user.id);if(pe)throw pe;
   await enter();
 }catch(err){showError('Não foi possível alterar a senha: '+err.message);}
 finally{b.disabled=false;b.textContent='Salvar Senha e Entrar';}
});
document.getElementById('captchaCanvas').addEventListener('click',generateCaptcha);
btn.disabled=true;
(async()=>{try{if(!await enter()){localChallenge();initWidget();}}catch{S.clear();showError('Não foi possível verificar a sessão. Tente novamente.');localChallenge();initWidget();}finally{btn.disabled=!!siteKey&&!captchaToken;}})();
});
