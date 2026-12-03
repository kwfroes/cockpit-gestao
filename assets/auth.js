(function() {
    // 1. Se estiver rodando dentro de um Iframe (app filho), pega o Supabase do Pai
    if (window !== window.parent && window.parent.supabaseClient) {
        window.supabaseClient = window.parent.supabaseClient;
        return; // Interrompe aqui, não cria uma nova conexão
    }

    // 2. Se for a janela principal (app Pai), cria a instância única
    if (!window.supabaseClient) {
        const supabaseUrl = 'https://whnzeysvqbtuecxmthht.supabase.co';
        const supabaseKey = 'sb_publishable_Gw4cFK56R9kms2ogg50UqA_ZhHi79qw';
        
        // Preferência por aba: sem persistência após encerramento da aba quando desmarcada.
        const modeKey = 'cockpit_session_only';
        const activeStorage = () => sessionStorage.getItem(modeKey) === '1' ? sessionStorage : localStorage;
        const authStorage = {
            getItem(key) { return activeStorage().getItem(key); },
            setItem(key, value) {
                const target = activeStorage();
                // Não apagar sessões persistentes de outras abas ao usar modo temporário.
                target.setItem(key, value);
            },
            removeItem(key) { activeStorage().removeItem(key); }
        };
        window.CockpitAuthPersistence = {
            setRemember(remember) {
                if (remember) sessionStorage.removeItem(modeKey);
                else sessionStorage.setItem(modeKey, '1');
            }
        };
        window.supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey, {
          auth: { storage: authStorage, persistSession: true }
        });
    }
})();