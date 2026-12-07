// Aba Laudo: resumo do que vai no PDF e o botão "Gerar laudo".
// Dois toques: o 1º gera o PDF; o 2º abre o Compartilhar. No iPhone a folha de compartilhamento
// só abre se for chamada direto do toque, sem espera antes.
import {
  obterImovel, atualizarImovel, listarFotosDoImovel, listarAssinaturas, obterMeusDados, gravarMeusDados,
} from './db.js';
import { SEM_PATOLOGIA } from './dominio.js';
import { reduzirImagem } from './foto.js';
import { compartilharArquivos } from './compartilhar.js';
import { esc, dataHora, mostrarMensagem, abrirTelaCheia } from './util.js';

const ESPERA_DIGITACAO_MS = 400;
const ROTULO = 'Gerar laudo';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** "Fulano (CREA 1234) · ART 99" — como sai na capa do laudo. */
function textoResponsavel({ nome, crea, art }) {
  const extras = [
    crea && (/^CREA/i.test(crea) ? crea : `CREA ${crea}`),
    art && `ART ${art}`,
  ].filter(Boolean).join(' · ');
  return extras ? `${nome} (${extras})` : nome;
}

export async function telaLaudo(conteudo, imovel, { mostrarEstado }) {
  const id = imovel.id;
  let meusDados = await obterMeusDados();
  // sem nome, o campo aparece aqui e continua até sair da aba (para corrigir o que foi digitado)
  const pedirNome = !meusDados.nome.trim();
  let pronto = null; // File do laudo já gerado, à espera do 2º toque
  let gerando = false;
  let geracao = 0; // muda quando o imóvel muda: o PDF que estiver sendo gerado já nasce velho
  let temporizador = null;
  let gravando = Promise.resolve();
  let nomePendente = null;

  conteudo.innerHTML = `
    <section class="laudo-resumo" aria-label="O que vai no laudo">
      <p id="laudo-fotos"></p>
      <p id="laudo-termo"></p>
      ${pedirNome ? '' : `<p>Responsável: ${esc(textoResponsavel(meusDados))}
        <a class="link-trocar" href="#/meus-dados">Mudar</a></p>`}
    </section>
    ${pedirNome ? `
      <label class="campo campo-destaque"><span class="rotulo">Seu nome</span>
        <input type="text" name="laudo-nome" autocapitalize="words" autocomplete="off">
        <span class="ajuda">Falta o seu nome em "Meus dados". Ele sai como responsável técnico no laudo.</span></label>` : ''}
    <details class="bloco" data-bloco="localizacao-projeto">
      <summary>
        <span class="bloco-titulo">Localização no projeto</span>
        <span class="bloco-resumo" id="resumo-localizacao"></span>
      </summary>
      <div class="bloco-corpo">
        <p class="ajuda">Item 10 do laudo. Pode ser anexado depois de fechada a vistoria: print do Google Maps
          ou do CAD com o imóvel e a distância ao offset do projeto.</p>
        <div id="imagem-localizacao"></div>
        <button type="button" class="botao botao-secundario" id="anexar-localizacao">Anexar imagem</button>
        <button type="button" class="link-perigo" id="remover-localizacao" hidden>Tirar a imagem</button>
        <input type="file" accept="image/*" id="entrada-localizacao" hidden>
        <label class="campo"><span class="rotulo">Distância ao offset do projeto (m)</span>
          <input type="number" name="distanciaOffset" min="0" step="0.1" inputmode="decimal"
            value="${esc(imovel.distanciaOffset ?? '')}"></label>
        <button type="button" class="botao botao-largo ok-proximo">OK</button>
      </div>
    </details>
    <button type="button" class="botao botao-largo" id="gerar-laudo">${ROTULO}</button>
    <p class="ajuda">O laudo sai em PDF, com as fotos e o termo. Depois de pronto, toque de novo para mandar
      (WhatsApp, Drive, e-mail).</p>`;

  const botao = conteudo.querySelector('#gerar-laudo');
  let urlLocalizacao = null;

  // ----- localização no projeto (imagem + distância) -----
  function desenharLocalizacao() {
    if (urlLocalizacao) URL.revokeObjectURL(urlLocalizacao);
    urlLocalizacao = null;
    const loc = imovel.localizacao;
    const lugar = conteudo.querySelector('#imagem-localizacao');
    if (loc?.imagem) {
      urlLocalizacao = URL.createObjectURL(loc.imagem);
      lugar.innerHTML = `<button type="button" class="miniatura-foto miniatura-unica" id="ver-localizacao" aria-label="Ver a imagem inteira"><img src="${urlLocalizacao}" alt=""></button>
        <p class="ajuda">Anexada em ${dataHora(loc.anexadaEm)}</p>`;
    } else {
      lugar.innerHTML = '<p class="ajuda">Nenhuma imagem anexada.</p>';
    }
    conteudo.querySelector('#anexar-localizacao').textContent = loc?.imagem ? 'Trocar imagem' : 'Anexar imagem';
    conteudo.querySelector('#remover-localizacao').hidden = !loc?.imagem;
    const partes = [
      loc?.imagem && 'imagem anexada',
      imovel.distanciaOffset != null && `${String(imovel.distanciaOffset).replace('.', ',')} m do offset`,
    ].filter(Boolean);
    const resumo = conteudo.querySelector('#resumo-localizacao');
    resumo.textContent = partes.length ? partes.join(', ').replace(/^./, (c) => c.toUpperCase()) : 'Falta anexar';
    resumo.classList.toggle('a-preencher', !partes.length);
  }

  async function gravarImovel(alteracoes, mensagem) {
    mostrarEstado('salvando', 'Salvando…');
    try {
      imovel = await atualizarImovel(id, alteracoes);
      geracao += 1; // o PDF que estiver sendo gerado já nasce velho
      descartarArquivoPronto();
      mostrarEstado('ok', 'Salvo');
      desenharLocalizacao();
      if (mensagem) mostrarMensagem(mensagem);
    } catch (erro) {
      console.error(erro);
      mostrarEstado('erro', 'Erro ao salvar');
      mostrarMensagem('Não foi possível salvar. Tente de novo.', 'erro');
    }
  }

  const entradaLocalizacao = conteudo.querySelector('#entrada-localizacao');
  conteudo.querySelector('#anexar-localizacao').addEventListener('click', () => entradaLocalizacao.click());
  entradaLocalizacao.addEventListener('change', async () => {
    const arquivo = entradaLocalizacao.files[0];
    entradaLocalizacao.value = '';
    if (!arquivo) return;
    const anexar = conteudo.querySelector('#anexar-localizacao');
    anexar.disabled = true;
    anexar.textContent = 'Preparando a imagem…';
    try {
      const { imagem, hash } = await reduzirImagem(arquivo);
      await gravarImovel({ localizacao: { imagem, hash, anexadaEm: new Date().toISOString() } }, 'Imagem anexada.');
    } catch (erro) {
      console.error(erro);
      mostrarMensagem(erro.message, 'erro');
      desenharLocalizacao();
    } finally {
      anexar.disabled = false;
    }
  });
  conteudo.querySelector('#remover-localizacao').addEventListener('click', async () => {
    if (!confirm('Tirar a imagem de localização deste laudo?')) return;
    await gravarImovel({ localizacao: null }, 'Imagem retirada.');
  });
  conteudo.addEventListener('click', (e) => {
    if (e.target.closest('#ver-localizacao') && imovel.localizacao?.imagem) abrirTelaCheia(imovel.localizacao.imagem);
    const ok = e.target.closest('.ok-proximo');
    if (ok) ok.closest('details.bloco').open = false;
  });
  let temporizadorDistancia = null;
  let distanciaPendente;
  const gravarDistancia = () => {
    clearTimeout(temporizadorDistancia);
    if (distanciaPendente === undefined) return Promise.resolve();
    const valorDigitado = distanciaPendente;
    distanciaPendente = undefined;
    return gravarImovel({ distanciaOffset: valorDigitado });
  };
  conteudo.querySelector('input[name="distanciaOffset"]').addEventListener('input', (e) => {
    distanciaPendente = e.target.value === '' ? null : Number(e.target.value);
    mostrarEstado('salvando', 'Salvando…');
    clearTimeout(temporizadorDistancia);
    temporizadorDistancia = setTimeout(gravarDistancia, ESPERA_DIGITACAO_MS);
  });
  const entradaNome = conteudo.querySelector('input[name="laudo-nome"]');

  const temNome = () => Boolean(meusDados.nome.trim());
  function atualizarBotao() {
    if (gerando) return;
    botao.textContent = pronto ? `Compartilhar ${pronto.name}` : ROTULO;
    botao.disabled = !temNome();
  }

  async function desenharResumo() {
    imovel = (await obterImovel(id)) ?? imovel;
    const [fotos, assinaturas] = await Promise.all([listarFotosDoImovel(id), listarAssinaturas(id)]);
    const comPatologia = fotos.filter((f) => f.patologias.length && !f.patologias.includes(SEM_PATOLOGIA)).length;
    conteudo.querySelector('#laudo-fotos').textContent = fotos.length
      ? `${plural(fotos.length, 'foto', 'fotos')}, ${comPatologia || 'nenhuma'} com patologia`
      : 'Nenhuma foto ainda';
    const ultima = [...assinaturas].sort((a, b) => b.assinadoEm.localeCompare(a.assinadoEm))[0];
    const termo = conteudo.querySelector('#laudo-termo');
    termo.classList.toggle('laudo-rascunho', !ultima);
    termo.textContent = !ultima ? 'Termo ainda não assinado — o laudo sai como RASCUNHO'
      : `${ultima.tipo === 'recusa' ? 'Termo de recusa' : 'Termo'} assinado em ${dataHora(ultima.assinadoEm)}`;
  }

  function descartarArquivoPronto() {
    if (!pronto) return;
    pronto = null;
    atualizarBotao();
  }

  // ----- nome digitado aqui vai para "Meus dados" -----
  function gravarNome() {
    clearTimeout(temporizador);
    if (nomePendente === null) return gravando;
    const nome = nomePendente;
    nomePendente = null;
    gravando = gravando.then(async () => {
      try {
        await gravarMeusDados({ nome });
        if (nomePendente === null) mostrarEstado('ok', 'Salvo');
      } catch (erro) {
        console.error(erro);
        if (nomePendente === null) nomePendente = nome;
        mostrarEstado('erro', 'Erro ao salvar');
        mostrarMensagem('Não foi possível salvar o nome. Tente de novo.', 'erro');
      }
    });
    return gravando;
  }

  entradaNome?.addEventListener('input', () => {
    meusDados = { ...meusDados, nome: entradaNome.value.trim() };
    nomePendente = meusDados.nome;
    geracao += 1; // o PDF que estiver sendo gerado leva o nome antigo: nasce velho
    descartarArquivoPronto(); // o nome está dentro do PDF
    atualizarBotao();
    mostrarEstado('salvando', 'Salvando…');
    clearTimeout(temporizador);
    temporizador = setTimeout(gravarNome, ESPERA_DIGITACAO_MS);
  });

  // ----- gerar e compartilhar -----
  async function gerar() {
    gerando = true;
    botao.disabled = true;
    botao.textContent = 'Gerando…';
    await gravarDistancia(); // antes de marcar a geração: gravar o imóvel descarta o PDF em preparo
    const minha = ++geracao;
    try {
      await gravarNome();
      // o gerador (e a biblioteca de PDF) só é carregado quando precisa; vem do aparelho, sem internet
      const { gerarLaudo } = await import('./laudo.js');
      const arquivo = await gerarLaudo(id, { responsavel: { ...meusDados } });
      if (minha === geracao) pronto = arquivo;
    } catch (erro) {
      console.error(erro);
      mostrarMensagem('Não foi possível gerar o laudo: ' + erro.message, 'erro');
    } finally {
      gerando = false;
      atualizarBotao();
    }
  }

  botao.addEventListener('click', () => {
    if (!pronto) {
      gerar();
      return;
    }
    const arquivo = pronto;
    // primeira coisa do toque, sem nenhum await antes (regra do iPhone)
    const envio = compartilharArquivos([arquivo], `Laudo ${id}`);
    botao.disabled = true;
    envio.then((resultado) => {
      if (resultado === 'cancelado') return; // o botão "Compartilhar" continua disponível
      if (pronto === arquivo) pronto = null;
      mostrarMensagem(resultado === 'baixado' ? `Laudo de ${id} baixado.` : `Laudo de ${id} enviado.`);
    }).catch((erro) => {
      console.error(erro);
      mostrarMensagem('Não foi possível mandar o laudo: ' + erro.message, 'erro');
    }).finally(atualizarBotao);
  });

  await desenharResumo();
  desenharLocalizacao();
  atualizarBotao();

  const sair = async () => {
    pronto = null;
    await gravarNome();
    await gravarDistancia();
    if (urlLocalizacao) URL.revokeObjectURL(urlLocalizacao);
  };
  sair.descartarArquivoPronto = () => {
    geracao += 1;
    descartarArquivoPronto();
  };
  sair.recarregar = desenharResumo; // a foto da fachada mudou no topo da tela
  return sair;
}
