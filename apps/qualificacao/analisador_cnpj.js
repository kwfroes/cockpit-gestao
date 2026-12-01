// Configuração do worker do PDF.js
if (typeof pdfjsLib !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
}

/**
 * ANALISADOR DE COMPROVANTE DE CNPJ (PDF e HTML)
 *
 * Fluxo: arquivo -> páginas de texto -> seções de CNAE -> lista deduplicada
 *        -> validação das descrições (cnae.json -> IBGE) -> cruzamento com as famílias
 *        -> diagnóstico (o que foi lido, o que foi validado, avisos).
 *
 * Principais garantias desta versão:
 *  - A leitura é feita PÁGINA A PÁGINA: cada página do comprovante repete o cabeçalho
 *    e traz a continuação dos CNAEs secundários, então nada depende de um único
 *    "encerrador" no texto inteiro.
 *  - Os títulos são localizados sem depender de acento nem de espaçamento exato.
 *  - O código de CNAE só é aceito no formato oficial (46.49-4-99 ou 4649-4/99),
 *    o que evita confundir CEP, telefone e CNPJ com CNAE.
 *  - O cruzamento com famílias recebe a base VIVA (a mesma da tela principal, vinda do
 *    Supabase). O JSON estático só é usado como último recurso e isso é avisado.
 */
const AnalisadorCnpj = {

    // ------------------------------------------------------------------
    // UTILITÁRIOS
    // ------------------------------------------------------------------

    /** Remove caracteres que poderiam virar HTML quando o texto for exibido na tela. */
    _limpar(valor) {
        return String(valor == null ? '' : valor)
            .replace(/[\u0000-\u001f\u007f]/g, ' ')
            .replace(/[<>]/g, ' ')
            .replace(/"/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
    },

    /** Versão MAIÚSCULA e sem acentos, com o MESMO comprimento do texto original (NFC). */
    _dobrar(textoNfc) {
        return textoNfc
            .replace(/[^\u0000-\u007f]/g, ch => {
                const d = ch.normalize('NFD')[0];
                return /[\u0000-\u007f]/.test(d) ? d : ' ';
            })
            .toUpperCase();
    },

    _formatarCnae(a, b, c, d) {
        return `${a}${b}-${c}/${d}`;
    },

    _soDigitos(valor) {
        return String(valor || '').replace(/\D/g, '');
    },

    _normalizarPorte(bruto) {
        const f = this._dobrar(String(bruto || '').normalize('NFC'));
        if (/\bDEMAIS\b/.test(f)) return 'DEMAIS';
        if (/\bEPP\b|PEQUENO/.test(f)) return 'EPP';
        if (/\bME\b|MICRO/.test(f)) return 'ME';
        return 'NÃO INFORMADO';
    },

    // CNPJ numérico ou alfanumérico (formato válido desde 2026).
    _REGEX_CNPJ: '[0-9A-Z]{2}\\.[0-9A-Z]{3}\\.[0-9A-Z]{3}\\/[0-9A-Z]{4}-\\d{2}',

    // ------------------------------------------------------------------
    // EXTRAÇÃO DE CNAEs A PARTIR DE TEXTO
    // ------------------------------------------------------------------

    _TITULO_CNAE: /CODIGO\s+E\s+DESCRICAO\s+DAS?\s+ATIVIDADES?\s+ECONOMICAS?\s+(PRINCIPAL|SECUNDARIAS)/g,

    // Marcadores que indicam que a seção de CNAEs terminou (dentro da mesma página).
    _FIM_SECAO: /CODIGO\s+E\s+DESCRICAO\s+DA\s+NATUREZA|\bLOGRADOURO\b|ENTE\s+FEDERATIVO|SITUACAO\s+CADASTRAL|CODIGO\s+QR|NUMERO\s+DE\s+INSCRICAO|REPUBLICA\s+FEDERATIVA|APROVADO\s+PELA\s+INSTRUCAO|EMITIDO\s+NO\s+DIA|ABOUT:BLANK|TERMO\s+DE\s+CIENCIA|OCUPACOES\s+SECUNDARIAS/,

    /**
     * Extrai os CNAEs de UMA página (ou de um texto único).
     * Retorna { itens: [{codigo, descricao, principal}], temTitulo, avisos }.
     */
    _extrairCnaesDeTexto(textoOriginal, { permitirLivre = false } = {}) {
        const base = String(textoOriginal || '').normalize('NFC');
        const f = this._dobrar(base);

        const titulos = [];
        const reT = new RegExp(this._TITULO_CNAE.source, 'g');
        let m;
        while ((m = reT.exec(f)) !== null) {
            titulos.push({ ini: m.index, fim: m.index + m[0].length, tipo: m[1] === 'PRINCIPAL' ? 'principal' : 'secundarias' });
        }

        const itens = [];
        const avisos = [];

        const lerSegmento = (ini, fim, principal) => {
            const seg = base.substring(ini, fim);
            const encontrados = [];
            const reC = /\b(\d{2})\.?(\d{2})-(\d)[-\/](\d{2})\b/g;
            let c;
            const marcas = [];
            while ((c = reC.exec(seg)) !== null) {
                marcas.push({ ini: c.index, fim: c.index + c[0].length, codigo: this._formatarCnae(c[1], c[2], c[3], c[4]) });
            }
            marcas.forEach((mk, i) => {
                const proximo = i + 1 < marcas.length ? marcas[i + 1].ini : seg.length;
                const descricao = this._limpar(seg.substring(mk.fim, proximo).replace(/^[\s\-–—:]+/, ''));
                encontrados.push({ codigo: mk.codigo, descricao, principal: principal && i === 0 });
            });
            return { encontrados, texto: seg };
        };

        if (titulos.length > 0) {
            titulos.forEach((t, i) => {
                const limiteProximoTitulo = i + 1 < titulos.length ? titulos[i + 1].ini : f.length;
                const reFim = new RegExp(this._FIM_SECAO.source, 'g');
                reFim.lastIndex = t.fim;
                const mf = reFim.exec(f);
                const fimSecao = Math.min(limiteProximoTitulo, mf ? mf.index : f.length);
                const { encontrados, texto } = lerSegmento(t.fim, fimSecao, t.tipo === 'principal');
                if (encontrados.length === 0 && !/NAO\s+INFORMADA/.test(this._dobrar(texto))) {
                    avisos.push(`Seção de ${t.tipo === 'principal' ? 'atividade principal' : 'atividades secundárias'} encontrada sem nenhum código de CNAE reconhecido.`);
                }
                itens.push(...encontrados);
            });
            return { itens, temTitulo: true, avisos, baixaConfianca: false };
        }

        // Sem títulos: só aceita varredura livre quando explicitamente permitido.
        if (permitirLivre) {
            const { encontrados } = lerSegmento(0, base.length, false);
            if (encontrados.length > 0) {
                return { itens: encontrados, temTitulo: false, avisos, baixaConfianca: false };
            }
        }
        return { itens: [], temTitulo: false, avisos, baixaConfianca: false };
    },

    /** Último recurso (formato desconhecido): regex frouxa; o resultado só vale se for validado depois. */
    _extrairCnaesFrouxo(textoOriginal) {
        const base = String(textoOriginal || '').normalize('NFC');
        const reC = /\d{2}[\.\s]*\d{2}[-\s]*\d[-\/\s]*\d{2}|\d{4}[-\.]?\d[-\/\s]*\d{2}/g;
        const marcas = [...base.matchAll(reC)];
        const itens = [];
        marcas.forEach((mk, i) => {
            const num = this._soDigitos(mk[0]);
            if (num.length !== 7) return;
            const ini = mk.index + mk[0].length;
            const fim = i + 1 < marcas.length ? marcas[i + 1].index : ini + 150;
            itens.push({
                codigo: `${num.substring(0, 4)}-${num.substring(4, 5)}/${num.substring(5, 7)}`,
                descricao: this._limpar(base.substring(ini, fim).replace(/^[\s\-–—:]+/, '')),
                principal: false
            });
        });
        return itens;
    },

    // ------------------------------------------------------------------
    // CAMPOS CADASTRAIS (texto)
    // ------------------------------------------------------------------

    _extrairCampos(textoCompleto) {
        const base = String(textoCompleto || '').normalize('NFC').replace(/\s+/g, ' ');
        const f = this._dobrar(base);

        const campos = { cnpj: 'CNPJ não encontrado', razaoSocial: 'Razão Social não encontrada', dataAbertura: '-', porte: 'NÃO INFORMADO' };

        let m = f.match(new RegExp('NUMERO DE INSCRICAO\\s+(' + this._REGEX_CNPJ + ')'));
        if (!m) m = f.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
        if (!m) m = f.match(new RegExp(this._REGEX_CNPJ));
        if (m) campos.cnpj = m[1] || m[0];

        m = f.match(/NOME EMPRESARIAL\s+(.*?)\s+(?=DATA DE (?:ABERTURA|CONSTITUICAO)|TITULO DO ESTABELECIMENTO|PORTE\b|CODIGO E DESCRICAO)/);
        if (m) campos.razaoSocial = this._limpar(base.substring(m.index + m[0].indexOf(m[1]), m.index + m[0].indexOf(m[1]) + m[1].length));

        m = f.match(/DATA DE (?:ABERTURA|CONSTITUICAO)\s*(\d{2}\/\d{2}\/\d{4})/) || f.match(/DATA DE INSCRICAO NO CNPJ\s*(\d{2}\/\d{2}\/\d{4})/);
        if (m) campos.dataAbertura = m[1];

        m = f.match(/\bPORTE(?:\s+DA\s+EMPRESA)?\s+([A-Z ]{2,40}?)\s+(?=CODIGO E DESCRICAO)/);
        if (m) campos.porte = this._normalizarPorte(m[1]);

        return campos;
    },

    // ------------------------------------------------------------------
    // LEITURA DE PDF
    // ------------------------------------------------------------------

    async extrairPaginasPdf(file) {
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const paginas = [];
            for (let i = 1; i <= pdf.numPages; i++) {
                const pagina = await pdf.getPage(i);
                const conteudo = await pagina.getTextContent();
                paginas.push(conteudo.items.map(item => item.str).join(' '));
            }
            return paginas;
        } catch (erro) {
            console.error('Erro ao ler PDF:', erro);
            throw new Error('Não foi possível ler o arquivo PDF.');
        }
    },

    /** Compatibilidade: devolve o texto inteiro do PDF. */
    async extrairDadosPdf(file) {
        return (await this.extrairPaginasPdf(file)).join(' ');
    },

    /** Interpreta as páginas de texto (PDF ou texto extraído de um HTML sem estrutura). */
    extrairInformacoesPaginas(paginas, fonte = 'PDF') {
        const textoCompleto = paginas.join(' ');
        const isMEI = /Certificado da Condi[çc][ãa]o de Microempreendedor Individual/i.test(textoCompleto);
        const avisos = [];
        let campos;
        let itens = [];
        const porPagina = [];
        let baixaConfianca = false;
        let modelo;

        if (isMEI) {
            modelo = 'CCMEI';
            campos = { cnpj: 'CNPJ não encontrado', razaoSocial: 'Razão Social não encontrada', dataAbertura: '-', porte: 'ME' };
            const t = textoCompleto.replace(/\s+/g, ' ');
            let m = t.match(new RegExp(this._REGEX_CNPJ, 'i')) || t.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
            if (m) campos.cnpj = m[0].toUpperCase();
            m = t.match(/Nome Empresarial\s+(.*?)\s+Capital Social/i);
            if (m) campos.razaoSocial = this._limpar(m[1]);
            m = t.match(/Data de Abertura\s*.*?\s*(\d{2}\/\d{2}\/\d{4})/i);
            if (m) campos.dataAbertura = m[1];

            const bloco = t.match(/Atividade Principal \(CNAE\)(.*)Termo de Ci[êe]ncia/i);
            const alvo = bloco ? bloco[1] : t;
            const r = this._extrairCnaesDeTexto(alvo, { permitirLivre: true });
            itens = r.itens;
            if (itens.length === 0) {
                itens = this._extrairCnaesFrouxo(alvo);
                baixaConfianca = itens.length > 0;
            }
            porPagina.push(itens.length);
            // No CCMEI o primeiro código listado é a atividade principal
            if (itens.length > 0) itens[0].principal = true;
        } else {
            modelo = 'Comprovante de Inscrição e de Situação Cadastral';
            campos = this._extrairCampos(textoCompleto);
            let algumTitulo = false;
            paginas.forEach((txt, idx) => {
                const r = this._extrairCnaesDeTexto(txt);
                if (r.temTitulo) algumTitulo = true;
                porPagina.push(r.itens.length);
                r.avisos.forEach(a => avisos.push(`Página ${idx + 1}: ${a}`));
                itens.push(...r.itens);
            });

            if (!algumTitulo) {
                avisos.push('Os títulos das seções de CNAE não foram localizados; foi feita uma varredura pelo formato oficial do código.');
                const r = this._extrairCnaesDeTexto(textoCompleto, { permitirLivre: true });
                itens = r.itens;
                if (itens.length === 0) {
                    itens = this._extrairCnaesFrouxo(textoCompleto);
                    baixaConfianca = itens.length > 0;
                    if (baixaConfianca) avisos.push('Formato de documento não reconhecido: apenas CNAEs confirmados no cnae.json/IBGE serão mantidos.');
                }
            }
        }

        return this._consolidar({ campos, itens, avisos, porPagina, fonte, modelo, paginas: paginas.length, baixaConfianca });
    },

    /** Compatibilidade com o nome antigo (recebe o texto inteiro). */
    extrairInformacoes(texto) {
        return this.extrairInformacoesPaginas([texto], 'PDF');
    },

    /** Deduplica, ordena (principal primeiro) e monta o objeto de informações. */
    _consolidar({ campos, itens, avisos, porPagina, fonte, modelo, paginas, baixaConfianca }) {
        const mapa = new Map();
        let duplicados = 0;
        itens.forEach(it => {
            if (!mapa.has(it.codigo)) {
                mapa.set(it.codigo, { codigo: it.codigo, descricao: it.descricao || 'Descrição não informada', principal: !!it.principal });
            } else {
                duplicados++;
                const atual = mapa.get(it.codigo);
                if (it.principal) atual.principal = true;
                if ((!atual.descricao || atual.descricao === 'Descrição não informada') && it.descricao) atual.descricao = it.descricao;
            }
        });

        let lista = [...mapa.values()];
        const principal = lista.find(c => c.principal);
        if (principal) lista = [principal, ...lista.filter(c => c !== principal)];
        else if (!baixaConfianca) avisos.push('A atividade econômica principal não foi identificada no documento.');

        if (lista.length === 0) avisos.push('Nenhum CNAE foi encontrado no documento.');

        return {
            cnpj: campos.cnpj,
            razaoSocial: campos.razaoSocial,
            dataAbertura: campos.dataAbertura,
            porte: campos.porte,
            cnaes: lista.map(c => c.codigo),
            cnaesDetalhados: lista,
            baixaConfianca: !!baixaConfianca,
            leitura: { fonte, modelo, paginas, cnaesPorPagina: porPagina, duplicadosIgnorados: duplicados, avisos }
        };
    },

    // ------------------------------------------------------------------
    // LEITURA DE HTML (comprovante salvo do site da Receita)
    // ------------------------------------------------------------------

    async _lerTextoArquivo(file) {
        const buf = await file.arrayBuffer();
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch (e) {
            return new TextDecoder('windows-1252').decode(buf);
        }
    },

    /** Texto de um elemento preservando quebras de linha dos <br>. Usa só a API básica de DOM. */
    _textoComQuebras(el) {
        let s = '';
        const rec = (n) => {
            if (n.nodeType === 3) { s += n.nodeValue; return; }
            if (n.nodeType !== 1) return;
            const tag = String(n.tagName || '').toLowerCase();
            if (tag === 'br') { s += '\n'; return; }
            if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template') return;
            Array.from(n.childNodes || []).forEach(rec);
        };
        rec(el);
        return s;
    },

    /** Percorre o DOM e agrupa em blocos { titulo, linhas } (estrutura section-title / section-data). */
    _blocosDoDom(doc) {
        const blocos = [];
        let atual = null;
        const temClasse = (el, nome) => (' ' + String((el.getAttribute && el.getAttribute('class')) || '') + ' ').indexOf(' ' + nome + ' ') !== -1;

        const percorrer = (n) => {
            if (!n || n.nodeType !== 1) return;
            const tag = String(n.tagName || '').toLowerCase();
            if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template') return;
            if (temClasse(n, 'section-title')) {
                atual = { titulo: this._limpar(this._textoComQuebras(n)), linhas: [] };
                blocos.push(atual);
                return;
            }
            if (temClasse(n, 'section-data')) {
                if (atual) {
                    this._textoComQuebras(n).split('\n').map(l => this._limpar(l)).filter(Boolean).forEach(l => atual.linhas.push(l));
                }
                return;
            }
            Array.from(n.childNodes || []).forEach(percorrer);
        };

        percorrer(doc.body || doc.documentElement);
        return blocos;
    },

    _textoPlanoDoDom(doc) {
        return this._textoComQuebras(doc.body || doc.documentElement);
    },

    _itensDeLinhas(linhas, principal) {
        const itens = [];
        const reLinha = /^(\d{2})\.?(\d{2})-(\d)[-\/](\d{2})\s*(?:[-–—:]\s*)?(.*)$/;
        linhas.forEach(l => {
            const m = l.match(reLinha);
            if (m) {
                itens.push({ codigo: this._formatarCnae(m[1], m[2], m[3], m[4]), descricao: this._limpar(m[5]), principal: principal && itens.length === 0 });
            } else if (itens.length > 0 && !/NAO\s+INFORMADA/.test(this._dobrar(l.normalize('NFC')))) {
                // linha de continuação da descrição anterior
                itens[itens.length - 1].descricao = this._limpar(itens[itens.length - 1].descricao + ' ' + l);
            }
        });
        return itens;
    },

    extrairInformacoesHtml(html) {
        if (typeof DOMParser === 'undefined') throw new Error('Este navegador não suporta a leitura de HTML.');
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const blocos = this._blocosDoDom(doc);
        const fold = (s) => this._dobrar(String(s).normalize('NFC'));
        const avisos = [];

        if (blocos.length === 0) {
            // HTML sem a estrutura conhecida: usa o texto corrido, com as mesmas regras do PDF.
            avisos.push('Estrutura do HTML não reconhecida; foi usada a leitura por texto.');
            const info = this.extrairInformacoesPaginas([this._textoPlanoDoDom(doc)], 'HTML');
            info.leitura.avisos.unshift(...avisos);
            return info;
        }

        const primeiro = (re) => {
            const b = blocos.find(x => re.test(fold(x.titulo)) && x.linhas.length > 0);
            return b ? b.linhas : [];
        };

        const campos = { cnpj: 'CNPJ não encontrado', razaoSocial: 'Razão Social não encontrada', dataAbertura: '-', porte: 'NÃO INFORMADO' };
        const lCnpj = primeiro(/^NUMERO DE INSCRICAO/);
        const mCnpj = lCnpj.join(' ').toUpperCase().match(new RegExp(this._REGEX_CNPJ));
        if (mCnpj) campos.cnpj = mCnpj[0];
        const lNome = primeiro(/^NOME EMPRESARIAL/);
        if (lNome.length) campos.razaoSocial = lNome[0];
        const lData = primeiro(/^DATA DE (ABERTURA|CONSTITUICAO)/);
        const mData = lData.join(' ').match(/\d{2}\/\d{2}\/\d{4}/) || primeiro(/^DATA DE INSCRICAO NO CNPJ/).join(' ').match(/\d{2}\/\d{2}\/\d{4}/);
        if (mData) campos.dataAbertura = mData[0];
        const lPorte = primeiro(/^PORTE/);
        if (lPorte.length) campos.porte = this._normalizarPorte(lPorte[0]);

        const itens = [];
        const porPagina = [];
        blocos.forEach(b => {
            const t = fold(b.titulo);
            if (/ATIVIDADE\s+ECONOMICA\s+PRINCIPAL/.test(t)) {
                const it = this._itensDeLinhas(b.linhas, true);
                if (it.length === 0 && !b.linhas.some(l => /NAO\s+INFORMADA/.test(fold(l)))) avisos.push('Atividade principal sem código de CNAE reconhecido.');
                itens.push(...it);
            } else if (/ATIVIDADES?\s+ECONOMICAS?\s+SECUNDARIAS/.test(t)) {
                const it = this._itensDeLinhas(b.linhas, false);
                porPagina.push(it.length);
                if (it.length === 0 && !b.linhas.some(l => /NAO\s+INFORMADA/.test(fold(l)))) avisos.push('Bloco de atividades secundárias sem código de CNAE reconhecido.');
                itens.push(...it);
            }
        });

        const blocosSecundarias = blocos.filter(b => /ATIVIDADES?\s+ECONOMICAS?\s+SECUNDARIAS/.test(fold(b.titulo))).length;
        return this._consolidar({
            campos, itens, avisos, porPagina, fonte: 'HTML',
            modelo: 'Comprovante de Inscrição e de Situação Cadastral',
            paginas: blocosSecundarias > 0 ? blocosSecundarias : 1,
            baixaConfianca: false
        });
    },

    // ------------------------------------------------------------------
    // BASES (famílias e dicionário de CNAE)
    // ------------------------------------------------------------------

    async carregarBaseJSON() {
        try {
            const resposta = await fetch('qualificacao_tecnica.json');
            if (!resposta.ok) throw new Error(`Erro HTTP: ${resposta.status}`);
            return await resposta.json();
        } catch (erro) {
            console.error('⚠️ [ERRO] Falha ao ler o arquivo qualificacao_tecnica.json:', erro);
            return [];
        }
    },

    async carregarDicionarioCNAE() {
        try {
            const resposta = await fetch('cnae.json');
            if (resposta.ok) return await resposta.json();
        } catch (erro) {
            console.warn('⚠️ [AVISO] Dicionário cnae.json não encontrado. Usando descrições do documento.');
        }
        return [];
    },

    // ------------------------------------------------------------------
    // CRUZAMENTO CNAE x FAMÍLIAS (ÚNICA IMPLEMENTAÇÃO — usada por todas as telas)
    // ------------------------------------------------------------------

    /**
     * Retorna:
     *  - familiasHabilitadas: famílias que possuem ao menos um CNAE da empresa (na ordem da base)
     *  - familiasPorCnae: { '4649499': [familia, ...] }
     *  - cnaesSemVinculo: CNAEs da empresa que não pertencem a nenhuma família
     *  - totalVinculos: soma de (CNAE, família)
     */
    analisarRelacionamentos(cnaesEmpresa, baseFamilias, extintos) {
        const codigos = (cnaesEmpresa || []).map(c => this._soDigitos(typeof c === 'string' ? c : (c && c.codigo)));
        const alvo = new Set(codigos.filter(Boolean));
        const familiasPorCnae = {};
        const habilitadasSet = new Set();

        (baseFamilias || []).forEach(fam => {
            const lista = Array.isArray(fam && fam.CNAEs) ? fam.CNAEs : [];
            lista.forEach(c => {
                if (!c || !c.codigo) return;
                const n = this._soDigitos(c.codigo);
                if (!alvo.has(n)) return;
                if (!familiasPorCnae[n]) familiasPorCnae[n] = [];
                if (!familiasPorCnae[n].includes(fam)) familiasPorCnae[n].push(fam);
                habilitadasSet.add(fam);
            });
        });

        const familiasHabilitadas = (baseFamilias || []).filter(f => habilitadasSet.has(f));
        const cnaesSemVinculo = [...alvo].filter(n => !familiasPorCnae[n]);
        const totalVinculos = Object.values(familiasPorCnae).reduce((s, arr) => s + arr.length, 0);

        // Famílias que usam um CNAE EXTINTO cujo sucessor a empresa possui: não aparecem como habilitadas por causa do
        // código antigo (nunca é habilitação automática: só aviso para reanálise).
        const possiveisPorExtinto = [];
        if (extintos && typeof extintos.get === 'function') {
            const formatar = (n) => `${n.substring(0, 4)}-${n.substring(4, 5)}/${n.substring(5, 7)}`;
            (baseFamilias || []).forEach(fam => {
                (Array.isArray(fam && fam.CNAEs) ? fam.CNAEs : []).forEach(c => {
                    if (!c || !c.codigo) return;
                    const ext = extintos.get(this._soDigitos(c.codigo));
                    if (!ext) return;
                    const emComum = (ext.sucessores || []).map(s => this._soDigitos(s)).filter(n => alvo.has(n));
                    if (emComum.length) possiveisPorExtinto.push({ familia: fam['Família'], descricaoFamilia: fam['Descrição'], cnaeExtinto: ext.codigo, cnaesDaEmpresa: emComum.map(formatar) });
                });
            });
        }
        return { familiasHabilitadas, familiasPorCnae, cnaesSemVinculo, totalVinculos, possiveisPorExtinto };
    },

    /** Mantida por compatibilidade com o restante do app. */
    cruzarComFamilias(cnaesEmpresa, baseFamilias) {
        if (!baseFamilias || baseFamilias.length === 0) {
            console.warn('⚠️ [ERRO] A base de famílias está vazia.');
            return [];
        }
        return this.analisarRelacionamentos(cnaesEmpresa, baseFamilias).familiasHabilitadas;
    },

    // ------------------------------------------------------------------
    // DESCRIÇÕES OFICIAIS: 1º cnae.json -> 2º IBGE (lotes) -> 3º texto do documento
    // ------------------------------------------------------------------

    async _consultarIbge(codigosFormatados) {
        const encontrados = new Map();
        const buscar = async (lista) => {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
            try {
                const pipe = lista.map(c => this._soDigitos(c)).join('|');
                const resp = await fetch(`https://servicodados.ibge.gov.br/api/v2/cnae/subclasses/${pipe}`, ctrl ? { signal: ctrl.signal } : undefined);
                if (!resp.ok) return false;
                const data = await resp.json();
                (Array.isArray(data) ? data : [data]).forEach(item => {
                    if (item && item.id && item.descricao) {
                        const id = String(item.id).padStart(7, '0');
                        encontrados.set(`${id.substring(0, 4)}-${id.substring(4, 5)}/${id.substring(5, 7)}`, item.descricao);
                    }
                });
                return true;
            } catch (e) {
                return false;
            } finally {
                if (timer) clearTimeout(timer);
            }
        };

        for (let i = 0; i < codigosFormatados.length; i += 30) {
            const lote = codigosFormatados.slice(i, i + 30);
            const ok = await buscar(lote);
            if (!ok && lote.length > 1) {
                // Um código inválido pode derrubar o lote inteiro: tenta um a um.
                await Promise.all(lote.map(c => buscar([c])));
            }
        }
        return encontrados;
    },

    // ------------------------------------------------------------------
    // PONTO DE ENTRADA
    // ------------------------------------------------------------------

    /**
     * @param {File} file               PDF ou HTML do comprovante
     * @param {Array} [baseFamilias]    base viva de famílias (familyData). Se omitida, usa o JSON estático.
     */
    async processar(file, baseFamilias, opcoes) {
        const nome = String((file && file.name) || '');
        const tipo = String((file && file.type) || '');
        const ehHtml = /\.html?$/i.test(nome) || /html/i.test(tipo);
        const ehPdf = /\.pdf$/i.test(nome) || /pdf/i.test(tipo);
        if (!ehHtml && !ehPdf) throw new Error('Formato não suportado. Envie o comprovante em PDF ou HTML.');

        let info;
        if (ehHtml) {
            const html = await this._lerTextoArquivo(file);
            info = this.extrairInformacoesHtml(html);
        } else {
            const paginas = await this.extrairPaginasPdf(file);
            info = this.extrairInformacoesPaginas(paginas, 'PDF');
        }
        return this.finalizar(info, baseFamilias, opcoes);
    },

    /** Valida descrições, cruza com famílias e monta o resultado final + diagnóstico. */
    async finalizar(info, baseFamiliasRecebida, opcoes) {
        const avisos = [...info.leitura.avisos];

        let baseFamilias = baseFamiliasRecebida;
        let origemBase = 'Base do sistema (Supabase)';
        if (!baseFamilias || baseFamilias.length === 0) {
            baseFamilias = await this.carregarBaseJSON();
            origemBase = 'JSON estático (pode estar desatualizado)';
            avisos.push('A base viva de famílias não estava disponível; foi usado o arquivo qualificacao_tecnica.json, que pode estar desatualizado em relação ao Supabase.');
        }
        const dicionarioCnae = await this.carregarDicionarioCNAE();

        // --- Validação / descrições oficiais ---
        const mapaLocal = new Map();
        (dicionarioCnae || []).forEach(c => { if (c && c.CNAE) mapaLocal.set(c.CNAE, c['DESCRIÇÃO']); });

        const descricoes = new Map();
        const paraIbge = [];
        info.cnaesDetalhados.forEach(c => {
            if (mapaLocal.has(c.codigo)) descricoes.set(c.codigo, mapaLocal.get(c.codigo));
            else paraIbge.push(c.codigo);
        });
        const validadosLocal = info.cnaesDetalhados.length - paraIbge.length;

        let validadosIbge = 0;
        if (paraIbge.length > 0) {
            const doIbge = await this._consultarIbge(paraIbge);
            doIbge.forEach((desc, cod) => { descricoes.set(cod, desc); validadosIbge++; });
        }

        let detalhados = info.cnaesDetalhados.map(c => ({
            codigo: c.codigo,
            descricao: descricoes.get(c.codigo) || c.descricao || 'Descrição não informada',
            principal: !!c.principal,
            validado: descricoes.has(c.codigo)
        }));

        const naoValidados = detalhados.filter(c => !c.validado).map(c => c.codigo);
        if (info.baixaConfianca) {
            detalhados = detalhados.filter(c => c.validado);
            if (naoValidados.length) avisos.push(`${naoValidados.length} código(s) descartado(s) por não existirem na CNAE.`);
        } else if (naoValidados.length > 0) {
            avisos.push(`${naoValidados.length} CNAE(s) não foram confirmados no cnae.json nem no IBGE: ${naoValidados.join(', ')}. Confira se foram lidos corretamente.`);
        }

        const cnaes = detalhados.map(c => c.codigo);

        // --- Cruzamento com famílias ---
        const rel = this.analisarRelacionamentos(cnaes, baseFamilias, opcoes && opcoes.extintos);
        const comVinculo = cnaes.length - rel.cnaesSemVinculo.length;
        rel.possiveisPorExtinto.forEach(p => avisos.push(
            `Família ${p.familia} usa o CNAE extinto ${p.cnaeExtinto}, e a empresa tem ${p.cnaesDaEmpresa.join(', ')} (CNAE atual correspondente). Ela não aparece como habilitada por causa do código antigo: reanalise essa família.`));

        return {
            cnpj: info.cnpj,
            razaoSocial: info.razaoSocial,
            dataAbertura: info.dataAbertura,
            porte: info.porte,
            totalCnaesEncontrados: cnaes.length,
            cnaes,
            cnaesDetalhados: detalhados.map(({ codigo, descricao, principal }) => ({ codigo, descricao, principal })),
            familiasHabilitadas: rel.familiasHabilitadas,
            diagnostico: {
                fonte: info.leitura.fonte,
                modelo: info.leitura.modelo,
                paginas: info.leitura.paginas,
                cnaesPorPagina: info.leitura.cnaesPorPagina,
                duplicadosIgnorados: info.leitura.duplicadosIgnorados,
                totalLidos: cnaes.length,
                validadosLocal,
                validadosIbge,
                naoValidados,
                cnaesComVinculo: comVinculo,
                cnaesSemVinculo: rel.cnaesSemVinculo.length,
                familiasHabilitadas: rel.familiasHabilitadas.length,
                totalVinculos: rel.totalVinculos,
                familiasComCnaeExtintoRelacionado: rel.possiveisPorExtinto.length,
                origemBaseFamilias: origemBase,
                totalFamiliasNaBase: baseFamilias.length,
                avisos
            }
        };
    }
};
