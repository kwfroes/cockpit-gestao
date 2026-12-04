// ==========================================================================================
// BUSCA E SUGESTÕES DE CNAE A PARTIR DO subclasses.json (CNAE-Subclasses 2.3, IBGE)
//
// Sem IA e sem rede depois do carregamento do arquivo:
//  - busca por palavra solta nos títulos, nas atividades e nas observações "compreende" (BM25);
//  - sugestão de CNAEs para uma família (texto do IBGE + famílias parecidas que já têm vínculos);
//  - sugestão de famílias para um CNAE (descrição das famílias + CNAEs parecidos + mesma classe/grupo).
//
// As observações "NÃO compreende" ficam FORA do índice de propósito: descrevem o que o CNAE não
// cobre, e incluí-las piorou os resultados nos testes. Elas continuam na tela de detalhes.
// ==========================================================================================

const K1 = 1.2;
const B = 0.6;
const PESOS_CAMPOS = { desc: 3, ativ: 2, comp: 1, ainda: 1 };
const TAMANHO_RADICAL = 6;

const PALAVRAS_VAZIAS = new Set([
    // as mesmas do motor atual
    'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'para', 'por', 'com', 'sem',
    'outros', 'outras', 'outro', 'outra', 'nao', 'especificados', 'especificado', 'especializado',
    'especializados', 'anteriormente', 'geral', 'gerais', 'uso', 'usos', 'diversos', 'diversas',
    'exceto', 'inclusive', 'atividades', 'atividade', 'produtos', 'produto', 'comercio', 'servicos',
    'servico', 'fabricacao', 'varejista', 'varejo', 'atacadista', 'atacado', 'a', 'o', 'os', 'as', 'ou',
    'que', 'se', 'seu', 'sua', 'seus', 'suas',
    // acrescentadas: aparecem nas observações do IBGE e não distinguem atividades
    'ate', 'ao', 'aos', 'pela', 'pelo', 'pelas', 'pelos', 'como', 'mais', 'menos', 'entre', 'sobre', 'sob',
    'ser', 'sao', 'tipo', 'tipos', 'etc', 'n', 'ex', 'demais', 'similares', 'semelhantes', 'incluindo',
    'vez', 'forma', 'sendo', 'tambem', 'ja', 'nesta', 'neste', 'desta', 'deste', 'esta', 'este', 'essa',
    'esse', 'um', 'uma', 'uns', 'umas', 'predominantemente', 'principalmente',
]);

// Mesma regra do motor: família de MATERIAL não recebe CNAE de atividade de serviço.
const SECOES_SERVICO = new Set(['F', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U']);
const PREFIXO_SERVICO = /^(servicos?\s+de|manutencao|reparacao|instalacao|montagem|assistencia\s+tecnica)\b/;

// ------------------------------------------------------------------
// Texto
// ------------------------------------------------------------------
export function normalizar(texto) {
    return String(texto == null ? '' : texto).replace(/\u00a0/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Palavra sem o plural (pneus -> pneu, elevadores -> elevador, ações -> ação)
function singular(palavra) {
    let w = palavra;
    if (w.length > 4) {
        if (/(oes|aes)$/.test(w)) w = w.slice(0, -3) + 'ao';
        else if (/ais$/.test(w)) w = w.slice(0, -3) + 'al';
        else if (/eis$/.test(w)) w = w.slice(0, -3) + 'el';
        else if (/res$/.test(w) && w.length > 5) w = w.slice(0, -2);
        else if (/s$/.test(w)) w = w.slice(0, -1);
    }
    return w;
}

function radical(palavra) {
    return singular(palavra).slice(0, TAMANHO_RADICAL);
}

function palavrasUteis(texto) {
    return (normalizar(texto).match(/[a-z0-9]+/g) || []).filter(w => !PALAVRAS_VAZIAS.has(w) && w.length >= 2 && !/^\d+$/.test(w));
}

export function tokens(texto) {
    return palavrasUteis(texto).map(radical);
}

const digitos = (v) => String(v == null ? '' : v).replace(/\D/g, '');
export const codigoFormatado = (dig) => `${dig.slice(0, 4)}-${dig.slice(4, 5)}/${dig.slice(5, 7)}`;

// Separa as observações da subclasse em: compreende / compreende ainda / não compreende / notas
export function separarObservacoes(observacoes) {
    const saida = { comp: [], ainda: [], nao: [], notas: [] };
    (Array.isArray(observacoes) ? observacoes : []).forEach(o => {
        const texto = String(o == null ? '' : o);
        const l = normalizar(texto).trim();
        let chave, corpo;
        if (l.startsWith('esta subclasse compreende ainda')) { chave = 'ainda'; corpo = texto.replace(/^\s*esta subclasse compreende ainda:?/i, ''); }
        else if (/^esta subclasse nao compreende/.test(l)) { chave = 'nao'; corpo = texto.replace(/^\s*esta subclasse n[aãAÃ]o compreende:?/i, ''); }
        else if (l.startsWith('esta subclasse compreende')) { chave = 'comp'; corpo = texto.replace(/^\s*esta subclasse compreende:?/i, ''); }
        else { chave = 'notas'; corpo = texto; }
        const itens = corpo.split(/(?:\r?\n)\s*-\s|^\s*-\s/).map(s => s.trim()).filter(Boolean);
        saida[chave].push(...(itens.length ? itens : [corpo.trim()]));
    });
    return saida;
}

// ------------------------------------------------------------------
// Estado: índice dos CNAEs (carregado uma vez)
// ------------------------------------------------------------------
let estado = novoEstado();
let promessaCarga = null;

function novoEstado() {
    return { carregado: false, carregando: false, erro: null, total: 0, docs: [], porDig: new Map(), idf: new Map(), inv: new Map(), avg: 1 };
}

export function statusSubclasses() {
    return { carregado: estado.carregado, carregando: estado.carregando, erro: estado.erro, total: estado.total };
}

export function obterSubclasse(dig) {
    const doc = estado.porDig.get(digitos(dig));
    return doc ? doc.bruto : null;
}

export function construirIndice(lista) {
    const novo = novoEstado();
    const df = new Map();
    (Array.isArray(lista) ? lista : []).forEach(x => {
        const dig = digitos(x && x.id).padStart(7, '0');
        if (dig.length !== 7 || !x || !x.descricao) return;
        const classe = x.classe || {}, grupo = classe.grupo || {}, divisao = grupo.divisao || {}, secao = divisao.secao || {};
        const obs = separarObservacoes(x.observacoes);
        const doc = {
            dig, codigo: codigoFormatado(dig), desc: String(x.descricao), descNorm: normalizar(x.descricao),
            secao: secao.id || null, ativ: Array.isArray(x.atividades) ? x.atividades.map(String) : [],
            comp: obs.comp, ainda: obs.ainda, bruto: x, tf: new Map(), L: 0,
        };
        const campos = { desc: doc.desc, ativ: doc.ativ.join(' ; '), comp: doc.comp.join(' ; '), ainda: doc.ainda.join(' ; ') };
        Object.entries(PESOS_CAMPOS).forEach(([campo, peso]) => {
            tokens(campos[campo]).forEach(t => { doc.tf.set(t, (doc.tf.get(t) || 0) + peso); doc.L += peso; });
        });
        doc.tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1));
        novo.docs.push(doc);
        novo.porDig.set(dig, doc);
    });
    const n = novo.docs.length;
    novo.avg = n ? novo.docs.reduce((s, d) => s + d.L, 0) / n : 1;
    df.forEach((v, t) => novo.idf.set(t, Math.log(1 + (n - v + 0.5) / (v + 0.5))));
    novo.docs.forEach((d, i) => d.tf.forEach((tf, t) => {
        if (!novo.inv.has(t)) novo.inv.set(t, []);
        novo.inv.get(t).push([i, tf]);
    }));
    novo.total = n;
    novo.carregado = n > 0;
    return novo;
}

// Carrega o subclasses.json uma única vez. Em caso de falha, uma nova chamada tenta de novo.
export function carregarSubclasses(opcoes = {}) {
    if (estado.carregado) return Promise.resolve({ ok: true, total: estado.total });
    if (promessaCarga) return promessaCarga;
    const url = opcoes.url || 'data/subclasses.json?v=1.2.2';
    const buscar = opcoes.fetchImpl || ((u, init) => fetch(u, init));
    estado.carregando = true;
    promessaCarga = (async () => {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 60000) : null;
        try {
            const resp = await buscar(url, ctrl ? { signal: ctrl.signal } : undefined);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const lista = await resp.json();
            if (!Array.isArray(lista) || lista.length < 1000) throw new Error(`arquivo incompleto (${Array.isArray(lista) ? lista.length : 0} subclasses)`);
            estado = construirIndice(lista);
            if (!estado.carregado) throw new Error('arquivo sem subclasses válidas');
            return { ok: true, total: estado.total };
        } catch (err) {
            const msg = err && err.name === 'AbortError' ? 'tempo esgotado ao baixar o arquivo' : ((err && err.message) || String(err));
            estado = Object.assign(novoEstado(), { erro: msg });
            return { ok: false, erro: msg };
        } finally {
            if (timer) clearTimeout(timer);
            promessaCarga = null;
        }
    })();
    return promessaCarga;
}

// Para testes: usa uma lista já carregada em memória
export function inicializarComLista(lista) {
    estado = construirIndice(lista);
    promessaCarga = null;
    return { ok: estado.carregado, total: estado.total };
}

export function reiniciar() {
    estado = novoEstado();
    promessaCarga = null;
}

// ------------------------------------------------------------------
// Ranking BM25 sobre os CNAEs
// ------------------------------------------------------------------
function bloqueadoParaMaterial(doc, tipoFamilia) {
    return tipoFamilia === 'M' && (SECOES_SERVICO.has(doc.secao) || PREFIXO_SERVICO.test(doc.descNorm));
}

function ordenarPorPontuacao(mapa) {
    return [...mapa].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0)));
}

function ranquearCnaes(tokensConsulta, permitir) {
    const pontos = new Map();
    const casados = new Map();
    new Set(tokensConsulta).forEach(t => {
        const lista = estado.inv.get(t);
        if (!lista) return;
        const idf = estado.idf.get(t);
        lista.forEach(([i, tf]) => {
            const d = estado.docs[i];
            if (permitir && !permitir(d)) return;
            const den = tf + K1 * (1 - B + B * d.L / estado.avg);
            pontos.set(d.dig, (pontos.get(d.dig) || 0) + idf * tf * (K1 + 1) / den);
            casados.set(d.dig, (casados.get(d.dig) || 0) + 1);
        });
    });
    return { lista: ordenarPorPontuacao(pontos), casados };
}

// ------------------------------------------------------------------
// Busca por palavra solta
// ------------------------------------------------------------------
// Regra (simples de explicar): cada palavra digitada tem que aparecer, INTEIRA ou como COMEÇO de palavra
// (para quem ainda está digitando), no título, nas atividades ou nas observações "compreende".
// Plural e acentos não importam. O BM25 só decide a ORDEM dos resultados.
function palavrasDoc(doc) {
    if (!doc._pal) {
        const texto = [doc.desc, ...doc.ativ, ...doc.comp, ...doc.ainda].join(' ; ');
        doc._pal = new Set((normalizar(texto).match(/[a-z0-9]+/g) || []).map(singular));
    }
    return doc._pal;
}

function palavraComecaCom(palavra, q) {
    return q.length < 3 ? palavra === q : palavra.startsWith(q);
}

function casaPalavra(conjunto, q) {
    if (q.length < 3) return conjunto.has(q);
    for (const w of conjunto) if (w.startsWith(q)) return true;
    return false;
}

function palavrasDaConsulta(consulta) {
    const vistas = new Set();
    const saida = [];
    palavrasUteis(consulta).forEach(w => {
        const q = singular(w);
        if (!vistas.has(q)) { vistas.add(q); saida.push({ original: w, q }); }
    });
    return saida;
}

// Radicais do índice que podem conter a palavra digitada
function radicaisCandidatos(q) {
    const base = q.slice(0, TAMANHO_RADICAL);
    if (q.length >= TAMANHO_RADICAL) return [base];
    const saida = [];
    if (estado.idf.has(base)) saida.push(base);
    if (q.length >= 3) {
        for (const r of estado.idf.keys()) {
            if (r !== base && r.startsWith(q)) { saida.push(r); if (saida.length >= 80) break; }
        }
    }
    return saida;
}

// Retorna { modo: 'todas' | 'alguma' | 'vazio', resultados: [{ dig, score }], semResultado: [palavras] }
//  - 'todas': só CNAEs que têm TODAS as palavras da consulta (o esperado de uma caixa de busca)
//  - 'alguma': nenhum CNAE tem todas as palavras; devolve os que têm alguma (a tela avisa)
//  - 'vazio': a consulta só tem palavras muito comuns, ou nenhuma palavra foi encontrada
export function buscarPorTexto(consulta, opcoes = {}) {
    const limite = opcoes.limite || 100;
    if (!estado.carregado) return { modo: 'vazio', resultados: [], semResultado: [] };
    const grupos = palavrasDaConsulta(consulta);
    const pontos = new Map();
    const casados = new Map();
    const gruposComResultado = new Set();
    grupos.forEach((g, gi) => {
        const melhor = new Map();
        radicaisCandidatos(g.q).forEach(r => {
            const lista = estado.inv.get(r);
            if (!lista) return;
            const idf = estado.idf.get(r);
            lista.forEach(([i, tf]) => {
                const d = estado.docs[i];
                if (opcoes.permitir && !opcoes.permitir(d)) return;
                const c = idf * tf * (K1 + 1) / (tf + K1 * (1 - B + B * d.L / estado.avg));
                if (c > (melhor.get(i) || 0)) melhor.set(i, c);
            });
        });
        melhor.forEach((c, i) => {
            const d = estado.docs[i];
            if (!casaPalavra(palavrasDoc(d), g.q)) return;
            pontos.set(d.dig, (pontos.get(d.dig) || 0) + c);
            if (!casados.has(d.dig)) casados.set(d.dig, new Set());
            casados.get(d.dig).add(gi);
            gruposComResultado.add(gi);
        });
    });
    const semResultado = grupos.filter((_, gi) => !gruposComResultado.has(gi)).map(g => g.original);
    if (gruposComResultado.size === 0) return { modo: 'vazio', resultados: [], semResultado };
    const lista = ordenarPorPontuacao(pontos);
    const todas = lista.filter(([dig]) => casados.get(dig).size === gruposComResultado.size);
    const escolhidos = todas.length > 0 ? todas : lista;
    return {
        modo: todas.length > 0 ? 'todas' : 'alguma',
        resultados: escolhidos.slice(0, limite).map(([dig, score]) => ({ dig, score })),
        semResultado,
    };
}

// Diz ONDE a consulta casou: título, atividade ou observação (e o trecho).
export function explicarCasamento(dig, consulta) {
    const doc = estado.porDig.get(digitos(dig));
    if (!doc) return null;
    const grupos = palavrasDaConsulta(consulta);
    if (grupos.length === 0) return null;
    const contarInteiro = (texto) => {
        const pal = new Set((normalizar(texto).match(/[a-z0-9]+/g) || []).map(singular));
        return grupos.filter(g => casaPalavra(pal, g.q)).length;
    };
    // plano B: casamento pelo radical (a sugestão por família usa radicais, não palavras inteiras)
    const qRad = new Set(tokens(consulta));
    const contarRadical = (texto) => new Set(tokens(texto).filter(t => qRad.has(t))).size;
    const procurar = (contar) => {
        const candidatos = [];
        const nt = contar(doc.desc);
        if (nt > 0) candidatos.push({ campo: 'titulo', trecho: doc.desc, n: nt, prioridade: 0 });
        const melhor = (lista, campo, rotulo, prioridade) => {
            let achado = null;
            lista.forEach(item => {
                const n = contar(item);
                if (n > 0 && (!achado || n > achado.n)) achado = { campo, rotulo, trecho: item, n, prioridade };
            });
            if (achado) candidatos.push(achado);
        };
        melhor(doc.ativ, 'atividade', 'Atividade', 1);
        melhor(doc.comp, 'observacao', 'Compreende', 2);
        melhor(doc.ainda, 'observacao', 'Compreende ainda', 3);
        candidatos.sort((a, b) => (b.n - a.n) || (a.prioridade - b.prioridade));
        return candidatos[0] || null;
    };
    return procurar(contarInteiro) || procurar(contarRadical);
}

// Divide o texto em partes marcando as palavras que casaram com a consulta (a tela escapa e destaca).
// Primeiro marca pelo mesmo critério da busca (palavra inteira ou começo de palavra); se nada casar assim
// (explicação feita pelo radical, nas sugestões por família), marca pelo radical.
export function partirTrecho(texto, consulta) {
    const original = String(texto == null ? '' : texto);
    const grupos = palavrasDaConsulta(consulta);
    const qRad = new Set(tokens(consulta));
    const montar = (criterio) => {
        const partes = [];
        let ultimo = 0;
        original.replace(/[A-Za-zÀ-ÿ0-9]+/g, (palavra, pos) => {
            if (pos > ultimo) partes.push({ texto: original.slice(ultimo, pos), destaque: false });
            partes.push({ texto: palavra, destaque: criterio(palavra) });
            ultimo = pos + palavra.length;
            return palavra;
        });
        if (ultimo < original.length) partes.push({ texto: original.slice(ultimo), destaque: false });
        return partes;
    };
    const porPalavra = montar(p => { const s = singular(normalizar(p)); return grupos.some(g => palavraComecaCom(s, g.q)); });
    if (porPalavra.some(p => p.destaque)) return porPalavra;
    return montar(p => { const r = tokens(p); return r.length > 0 && qRad.has(r[0]); });
}

// ------------------------------------------------------------------
// Estruturas das FAMÍLIAS (refeitas a cada pedido: refletem os vínculos atuais)
// ------------------------------------------------------------------
function indiceTextoFamilias(lista) {
    const df = new Map();
    const inv = new Map();
    lista.forEach((f, i) => {
        const cont = new Map();
        f.tokens.forEach(t => cont.set(t, (cont.get(t) || 0) + 1));
        cont.forEach((c, t) => {
            df.set(t, (df.get(t) || 0) + 1);
            if (!inv.has(t)) inv.set(t, []);
            inv.get(t).push([i, c]);
        });
    });
    const n = lista.length;
    const idf = new Map();
    df.forEach((v, t) => idf.set(t, Math.log(1 + (n - v + 0.5) / (v + 0.5))));
    const media = n ? lista.reduce((s, f) => s + f.tokens.length, 0) / n : 1;
    return { lista, inv, idf, media: media || 1 };
}

function pontoFamilia(ind, i, t, tf) {
    return ind.idf.get(t) * tf * 2.2 / (tf + 1.2 * (0.4 + 0.6 * ind.lista[i].tokens.length / ind.media));
}

function prepararFamilias(familias, { corpusCompleto = true } = {}) {
    const todas = [];
    (familias || []).forEach(f => {
        if (!f) return;
        const rel = new Set();
        (f.CNAEs || []).forEach(c => { const d = digitos(c && c.codigo); if (estado.porDig.has(d)) rel.add(d); });
        todas.push({ cod: String(f['Família']), tipo: f.Tipo, tokens: tokens(f['Descrição']), rel });
    });
    const comVinculo = todas.filter(f => f.rel.size > 0);
    const vinculadas = new Map(); // dig -> Set(cod)
    comVinculo.forEach(f => f.rel.forEach(d => {
        if (!vinculadas.has(d)) vinculadas.set(d, new Set());
        vinculadas.get(d).add(f.cod);
    }));
    return {
        comVinculo,
        idxVinculo: indiceTextoFamilias(comVinculo),
        idxTexto: corpusCompleto ? indiceTextoFamilias(todas) : indiceTextoFamilias(comVinculo),
        porCod: new Map(todas.map(f => [f.cod, f])),
        vinculadas,
    };
}

function fusao(listas, pesos, k) {
    const sc = new Map();
    listas.forEach((lst, j) => lst.forEach((chave, i) => sc.set(chave, (sc.get(chave) || 0) + pesos[j] / (k + i + 1))));
    return ordenarPorPontuacao(sc);
}

// ------------------------------------------------------------------
// FAMÍLIA -> CNAEs
// ------------------------------------------------------------------
// familia: { 'Família', 'Descrição', Tipo, CNAEs }; familias: lista completa (para aprender com as parecidas)
// opcoes: { limite = 8, pesoFamilias = 0.75, vizinhas = 20, k = 10, incluirVinculados = false }
export function sugerirCnaesParaFamilia(familia, familias, opcoes = {}) {
    if (!estado.carregado || !familia) return [];
    const { limite = 8, pesoFamilias = 0.75, vizinhas = 20, k = 10, incluirVinculados = false } = opcoes;
    const tipo = familia.Tipo;
    const cod = String(familia['Família'] == null ? '' : familia['Família']);
    const jaTem = new Set((familia.CNAEs || []).map(c => digitos(c && c.codigo)).filter(Boolean));
    const permitido = (doc) => !bloqueadoParaMaterial(doc, tipo) && (incluirVinculados || !jaTem.has(doc.dig));

    // 1) texto do IBGE
    const tokensFam = tokens(familia['Descrição']);
    const porTexto = ranquearCnaes(tokensFam, permitido).lista;

    // 2) famílias parecidas que já têm vínculos
    const prep = prepararFamilias(familias);
    const ind = prep.idxVinculo;
    const pontos = new Map();
    new Set(tokensFam).forEach(t => {
        const lista = ind.inv.get(t);
        if (!lista) return;
        lista.forEach(([i, tf]) => {
            if (ind.lista[i].cod === cod) return;
            pontos.set(i, (pontos.get(i) || 0) + pontoFamilia(ind, i, t, tf));
        });
    });
    const topo = [...pontos].sort((a, b) => b[1] - a[1]).slice(0, vizinhas);
    const porFamilias = new Map();
    const contribuicao = new Map();
    if (topo.length) {
        const max = topo[0][1];
        topo.forEach(([i, s]) => {
            const f = ind.lista[i];
            f.rel.forEach(d => {
                const doc = estado.porDig.get(d);
                if (!permitido(doc)) return;
                porFamilias.set(d, (porFamilias.get(d) || 0) + s / max);
                if (!contribuicao.has(d)) contribuicao.set(d, []);
                contribuicao.get(d).push(f.cod);
            });
        });
    }
    const listaFamilias = ordenarPorPontuacao(porFamilias).map(p => p[0]);
    const listaTexto = porTexto.map(p => p[0]);
    const posTexto = new Map(listaTexto.map((d, i) => [d, i]));

    return fusao([listaTexto, listaFamilias], [1, pesoFamilias], k).slice(0, limite).map(([dig, score]) => {
        const doc = estado.porDig.get(dig);
        const origens = [];
        if (posTexto.has(dig) && posTexto.get(dig) < 20) {
            const ex = explicarCasamento(dig, familia['Descrição']);
            origens.push({ tipo: 'texto', campo: ex ? ex.campo : null, rotulo: ex ? ex.rotulo || null : null, trecho: ex ? ex.trecho : null });
        }
        if (contribuicao.has(dig)) origens.push({ tipo: 'familias', familias: contribuicao.get(dig).slice(0, 3) });
        return { dig, codigo: doc.codigo, descricao: doc.desc, secao: doc.secao, score, origens };
    });
}

// ------------------------------------------------------------------
// CNAE -> FAMÍLIAS
// ------------------------------------------------------------------
// opcoes: { limite = 10, k = 10, pesos = [1, 0.7, 0.5], vizinhos = 15, corpusCompleto = true, incluirVinculadas = false }
export function sugerirFamiliasParaCnae(dig, familias, opcoes = {}) {
    if (!estado.carregado) return [];
    const doc = estado.porDig.get(digitos(dig));
    if (!doc) return [];
    const { limite = 10, k = 10, pesos = [1, 0.7, 0.5], vizinhos = 15, corpusCompleto = true, incluirVinculadas = false } = opcoes;
    const prep = prepararFamilias(familias, { corpusCompleto });
    const jaLigadas = prep.vinculadas.get(doc.dig) || new Set();
    const permitida = (f) => !bloqueadoParaMaterial(doc, f.tipo) && (incluirVinculadas || !jaLigadas.has(f.cod));

    // 1) descrição das famílias x texto do CNAE (título com peso 1; atividades com peso 0,4)
    const consulta = new Map();
    tokens(doc.desc).forEach(t => consulta.set(t, 1.0));
    tokens(doc.ativ.join(' ; ')).forEach(t => { if (!consulta.has(t)) consulta.set(t, 0.4); });
    const ind = prep.idxTexto;
    const pTexto = new Map();
    consulta.forEach((peso, t) => {
        const lista = ind.inv.get(t);
        if (!lista) return;
        lista.forEach(([i, tf]) => {
            const f = ind.lista[i];
            if (!permitida(f)) return;
            pTexto.set(f.cod, (pTexto.get(f.cod) || 0) + peso * pontoFamilia(ind, i, t, tf));
        });
    });
    const listaTexto = ordenarPorPontuacao(pTexto).map(p => p[0]);

    // 2) CNAEs parecidos (texto do IBGE) que já têm famílias -> as famílias deles
    const parecidos = ranquearCnaes([...tokens(doc.desc), ...tokens(doc.ativ.join(' ; '))])
        .lista.filter(([x]) => x !== doc.dig && prep.vinculadas.has(x)).slice(0, vizinhos);
    const pParec = new Map();
    const viaCnae = new Map();
    if (parecidos.length) {
        const max = parecidos[0][1];
        parecidos.forEach(([x, s]) => {
            prep.vinculadas.get(x).forEach(cod => {
                const f = prep.porCod.get(cod);
                if (!permitida(f)) return;
                pParec.set(cod, (pParec.get(cod) || 0) + s / max);
                if (!viaCnae.has(cod)) viaCnae.set(cod, []);
                viaCnae.get(cod).push(x);
            });
        });
    }
    const listaParec = ordenarPorPontuacao(pParec).map(p => p[0]);

    // 3) CNAEs da mesma classe (5 dígitos) ou do mesmo grupo (3 dígitos) -> as famílias deles
    const pHier = new Map();
    const viaHier = new Map();
    prep.vinculadas.forEach((fams, x) => {
        if (x === doc.dig) return;
        const peso = x.slice(0, 5) === doc.dig.slice(0, 5) ? 2.0 : (x.slice(0, 3) === doc.dig.slice(0, 3) ? 0.6 : 0);
        if (!peso) return;
        fams.forEach(cod => {
            const f = prep.porCod.get(cod);
            if (!permitida(f)) return;
            pHier.set(cod, (pHier.get(cod) || 0) + peso);
            if (!viaHier.has(cod)) viaHier.set(cod, []);
            viaHier.get(cod).push(x);
        });
    });
    const listaHier = ordenarPorPontuacao(pHier).map(p => p[0]);

    const pos = (lista) => new Map(lista.map((c, i) => [c, i]));
    const posTexto = pos(listaTexto), posParec = pos(listaParec), posHier = pos(listaHier);
    return fusao([listaTexto, listaParec, listaHier], pesos, k).slice(0, limite).map(([cod, score]) => {
        const origens = [];
        if (posTexto.has(cod) && posTexto.get(cod) < 15) origens.push({ tipo: 'texto' });
        if (posParec.has(cod) && posParec.get(cod) < 15) origens.push({ tipo: 'cnaesParecidos', cnaes: viaCnae.get(cod).slice(0, 2).map(codigoFormatado) });
        if (posHier.has(cod) && posHier.get(cod) < 15) origens.push({ tipo: 'hierarquia', cnaes: viaHier.get(cod).slice(0, 2).map(codigoFormatado) });
        return { cod, score, origens };
    });
}
