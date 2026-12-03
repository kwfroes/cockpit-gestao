/* Cockpit 2.0.0 — contrato compartilhado de sessão. */
window.CockpitSession = (() => {
  const fields = 'name, role, avatar_url, apelido, precisa_trocar_senha, allowed_apps, status, coordenacao, responsavel, user_dash';
  const client = () => window.supabaseClient;
  async function read() {
    const {data, error} = await client().auth.getSession();
    if (error) throw error;
    if (!data.session) return null;
    const user = data.session.user;
    const result = await client().from('profiles').select(fields).eq('id', user.id).single();
    if (result.error || !result.data) throw result.error || new Error('Perfil indisponível.');
    return {user, profile: result.data};
  }
  function clear() { for (const key of Object.keys(sessionStorage)) if (key.startsWith('cockpit_user_') || key === 'cockpit_auth_token' || key === 'cockpit_allowed_apps') sessionStorage.removeItem(key); }
  function populate({user, profile}) {
    clear();
    const values = {cockpit_auth_token:'valid',cockpit_user_email:user.email,cockpit_user_realname:profile.name || user.user_metadata?.name || user.email.split('@')[0],cockpit_user_role:profile.role || 'user',cockpit_user_apelido:profile.apelido || '',cockpit_user_coordenacao:profile.coordenacao || '',cockpit_user_responsavel:profile.responsavel ?? false,cockpit_user_dash:profile.user_dash || '',cockpit_allowed_apps:JSON.stringify(profile.allowed_apps || ['#home'])};
    if (profile.avatar_url) values.cockpit_user_avatar=profile.avatar_url;
    for (const [key,value] of Object.entries(values)) sessionStorage.setItem(key,value);
  }
  function go(page) { location.replace(new URL(page + location.hash, location.href)); }
  return {read,clear,populate,go};
})();
