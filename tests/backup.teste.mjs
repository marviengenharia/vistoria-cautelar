// ZIP (criar/ler) e compartilhar arquivos.
export default async function ({ page, browser, base, ok }) {
  await page.goto(base + 'manifest.json');
  const r = await page.evaluate(async () => {
    const { criarZip, lerZip } = await import('/js/zip.js');
    const { compartilharArquivos } = await import('/js/compartilhar.js');
    const out = {};

    const bytes = new Uint8Array(256).map((_, i) => i);
    const grande = new Uint8Array(300 * 1024).map((_, i) => (i * 7 + (i >> 8)) & 255);
    const zip = await criarZip([
      { nome: 'observações/ação.txt', dados: 'Olá, vistoria é útil' },
      { nome: 'fotos/bytes.bin', dados: bytes },
      { nome: 'fotos/grande.jpg', dados: new Blob([grande]) },
    ]);
    out.tipo = zip.type;
    const buf = new Uint8Array(await zip.arrayBuffer());
    out.temCentral = [...buf].some((_, i) => buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 1 && buf[i + 3] === 2);
    out.fim = buf[buf.length - 22] === 0x50 && buf[buf.length - 21] === 0x4b && buf[buf.length - 20] === 5 && buf[buf.length - 19] === 6;
    out.assin = buf[2] === 3 && buf[3] === 4;

    const mapa = await lerZip(zip);
    out.nomes = [...mapa.keys()];
    out.texto = new TextDecoder().decode(mapa.get('observações/ação.txt'));
    const igual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    out.bytes = igual(mapa.get('fotos/bytes.bin'), bytes);
    out.grande = igual(mapa.get('fotos/grande.jpg'), grande);

    const ruim = buf.slice();
    ruim[Math.floor(buf.length / 2)] ^= 0xff;
    try { await lerZip(new Blob([ruim])); out.erro = 'nao lancou'; } catch (e) { out.erro = e.message; }
    try { await lerZip(new Blob(['lixo'])); out.erroLixo = 'nao lancou'; } catch (e) { out.erroLixo = e.message; }

    let cliques = 0;
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { cliques++; out.download = this.download; };
    out.compart = await compartilharArquivos(
      [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')], 'Teste');
    out.cliques = cliques;
    // a folha existe mas falha (ex.: Chrome do Android com .zip): baixa e diz 'baixado', nunca 'compartilhado'
    navigator.canShare = () => true;
    navigator.share = () => Promise.reject(new DOMException('não permitido', 'NotAllowedError'));
    cliques = 0;
    const downloadSemSuporte = out.download;
    out.compartFalhou = await compartilharArquivos([new File(['c'], 'c.zip')], 'Teste');
    out.cliquesFalhou = cliques;
    out.download = downloadSemSuporte;
    delete navigator.canShare;
    delete navigator.share;
    HTMLAnchorElement.prototype.click = original;
    return out;
  });
  ok(r.tipo === 'application/zip', 'zip: tipo application/zip');
  ok(r.assin && r.temCentral && r.fim, 'zip: assinaturas PK local, central e fim');
  ok(r.nomes.length === 3 && r.nomes[0] === 'observações/ação.txt', 'zip: nomes com acento preservados');
  ok(r.texto === 'Olá, vistoria é útil', 'zip: texto com acento volta igual');
  ok(r.bytes && r.grande, 'zip: bytes 0-255 e blob de 300 KB voltam iguais');
  ok(r.erro === 'Arquivo de backup danificado.', 'zip: byte trocado → danificado');
  ok(r.erroLixo === 'Arquivo de backup danificado.', 'zip: arquivo que não é zip → danificado');
  ok(r.compart === 'baixado' && r.cliques === 2 && r.download === 'b.txt', 'compartilhar: sem suporte baixa cada arquivo');
  ok(r.compartFalhou === 'baixado' && r.cliquesFalhou === 1, `compartilhar: erro da folha (não cancelamento) baixa e devolve "baixado" (${r.compartFalhou})`);

  // ---------- backup de um imóvel ----------
  const b = await page.evaluate(async () => {
    const db = await import('/js/db.js');
    const { montarBackup, imoveisSemBackup, registrarBackup } = await import('/js/backup.js');
    const { lerZip } = await import('/js/zip.js');
    const { impressaoDigital } = await import('/js/foto.js');
    const out = {};
    const pausa = () => new Promise((res) => setTimeout(res, 5));
    const igual = (a, b2) => a.length === b2.length && a.every((v, i) => v === b2[i]);
    const bytesDe = async (blob) => new Uint8Array(await blob.arrayBuffer());
    // bytes "de imagem" com todos os valores 0-255 (dados de teste, não são fotos reais)
    const jpg = (n) => new Blob([new Uint8Array(1000 + n).map((_, i) => (i * 31 + n) & 255)], { type: 'image/jpeg' });
    const png = (n) => new Blob([new Uint8Array(500 + n).map((_, i) => (i * 17 + n) & 255)], { type: 'image/png' });
    const processada = async (n) => { const foto = jpg(n); return { foto, miniatura: jpg(n + 50), hash: await impressaoDigital(foto) }; };

    const im = await db.criarImovel();
    const id = im.id;
    await db.atualizarImovel(id, { endereco: 'Rua de Teste, 1', estaca: '40', lado: 'LE' });
    const comFachada = await db.definirFachada(id, await processada(1));
    const sala = await db.criarAmbiente(id, 'Sala');
    const foto = await db.adicionarFoto(id, sala.id, await processada(2));
    await db.atualizarFoto(foto.id, { patologias: ['trinca'], local: 'parede' });
    const ids = (await db.listarFotosDoImovel(id)).map((f) => f.id);
    const ass = await db.gravarAssinatura(id, {
      tipo: 'ciencia', texto: 'termo de teste', inicio: new Date().toISOString(), idsFotosConferidas: ids,
      ocupante: { nome: 'Pessoa Teste', documento: '000', assinatura: png(1) },
      vistoriador: { nome: 'Vistoriador Teste', assinatura: png(2) },
    });

    // ---- montarBackup ----
    const arquivo = await montarBackup(id);
    const d = new Date();
    const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.nome = arquivo.name;
    out.nomeEsperado = `${id}_${hoje}.zip`;
    out.tipo = arquivo.type;
    out.ehFile = arquivo instanceof File;
    const mapa = await lerZip(arquivo);
    out.arquivos = [...mapa.keys()].sort();
    const json = JSON.parse(new TextDecoder().decode(mapa.get('imovel.json')));
    out.formato = json.formato;
    out.geradoEm = typeof json.geradoEm === 'string' && !Number.isNaN(Date.parse(json.geradoEm));
    out.imovel = json.imovel.id === id && json.imovel.endereco === 'Rua de Teste, 1';
    out.fachada = JSON.stringify(json.imovel.fachada) === JSON.stringify({ fotoId: comFachada.fachada.fotoId, tiradaEm: comFachada.fachada.tiradaEm });
    out.ambientes = json.ambientes.map((a) => a.nome).sort().join();

    const banco = await db.listarFotosDoImovel(id);
    out.fotosConferem = json.fotos.length === 2 && (await Promise.all(banco.map(async (f) => {
      const j = json.fotos.find((x) => x.id === f.id);
      const zipFoto = mapa.get(`fotos/${f.id}.jpg`);
      return j && !('blob' in j) && !('miniatura' in j)
        && j.hash === f.hash && j.tiradaEm === f.tiradaEm && j.ambienteId === f.ambienteId
        && JSON.stringify(j.patologias) === JSON.stringify(f.patologias)
        && igual(zipFoto, await bytesDe(f.blob))
        && igual(mapa.get(`miniaturas/${f.id}.jpg`), await bytesDe(f.miniatura))
        && (await impressaoDigital(new Blob([zipFoto]))) === f.hash;
    }))).every(Boolean);

    const [jAss] = json.assinaturas;
    const [bAss] = await db.listarAssinaturas(id);
    out.assinatura = {
      codigo: jAss.codigo === ass.codigo && jAss.codigo === bAss.codigo,
      caminhos: [jAss.ocupante.assinatura, jAss.vistoriador.assinatura].join(),
      caminhosEsperados: [`assinaturas/${ass.id}-ocupante.png`, `assinaturas/${ass.id}-vistoriador.png`].join(),
      testemunha: jAss.testemunha,
      nomes: jAss.ocupante.nome === 'Pessoa Teste' && jAss.ocupante.documento === '000',
      fotos: JSON.stringify(jAss.fotos) === JSON.stringify(bAss.fotos),
      png: igual(mapa.get(`assinaturas/${ass.id}-ocupante.png`), await bytesDe(bAss.ocupante.assinatura))
        && igual(mapa.get(`assinaturas/${ass.id}-vistoriador.png`), await bytesDe(bAss.vistoriador.assinatura)),
    };
    // o código recalculado a partir do que está no zip bate com o gravado
    const comImagens = { ...jAss };
    for (const p of ['ocupante', 'testemunha', 'vistoriador']) {
      if (jAss[p]) comImagens[p] = { ...jAss[p], assinatura: new Blob([mapa.get(jAss[p].assinatura)]) };
    }
    out.codigoRecalculado = (await db.codigoDaAssinatura(comImagens)) === jAss.codigo;
    // o banco continua igual depois do backup
    out.bancoIntacto = (await db.obterImovel(id)).fachada.miniatura instanceof Blob
      && (await db.obterFoto(foto.id)).blob instanceof Blob;

    // ---- sem backup / registrar ----
    const pendentes = async () => (await imoveisSemBackup()).map((p) => p.id);
    const semBackup = await imoveisSemBackup();
    out.antes = semBackup.some((p) => p.id === id);
    out.desdeIgual = semBackup.find((p) => p.id === id)?.desde === (await db.obterImovel(id)).criadoEm;
    await pausa();
    await registrarBackup([id]);
    out.depoisRegistrar = (await pendentes()).includes(id);
    const backups = await db.obterConfig('backups');
    out.configBackups = typeof backups?.[id] === 'string';
    // com backup anterior: "desde" = hora desse backup (não a da última mudança)
    await pausa();
    await db.atualizarImovel(id, { observacoes: 'mudou depois do backup' });
    out.desdeBackup = (await imoveisSemBackup()).find((p) => p.id === id)?.desde === backups[id];

    // cada mudança no imóvel ou em algo dele põe o imóvel de volta em "sem backup"
    out.volta = {};
    const volta = async (rotulo, acao, alvo = id) => {
      await pausa();
      await registrarBackup([alvo]);
      await pausa();
      const r = await acao();
      out.volta[rotulo] = (await pendentes()).includes(alvo);
      return r;
    };
    await volta('atualizarFoto', () => db.atualizarFoto(foto.id, { patologias: ['trinca', 'umidade'] }));
    await volta('atualizarImovel', () => db.atualizarImovel(id, { referencia: 'perto da praça' }));
    const quarto = await volta('criarAmbiente', () => db.criarAmbiente(id, 'Quarto'));
    const fotoQuarto = await volta('adicionarFoto', async () => db.adicionarFoto(id, quarto.id, await processada(3)));
    await volta('excluirFoto', () => db.excluirFoto(fotoQuarto.id));
    await volta('excluirAmbiente', () => db.excluirAmbiente(quarto.id));
    const outro = await db.criarImovel();
    await volta('definirFachada', async () => db.definirFachada(outro.id, await processada(4)), outro.id);
    const idsAgora = (await db.listarFotosDoImovel(id)).map((f) => f.id);
    await volta('gravarAssinatura', () => db.gravarAssinatura(id, {
      tipo: 'ciencia', texto: 'termo 2', idsFotosConferidas: idsAgora,
      ocupante: { nome: 'Pessoa Teste', assinatura: png(3) }, vistoriador: { nome: 'Vistoriador Teste', assinatura: png(4) },
    }));
    // um imóvel com backup não volta por mudança em outro imóvel
    await pausa();
    await registrarBackup([id, outro.id]);
    await pausa();
    await db.atualizarImovel(outro.id, { endereco: 'Outra rua' });
    const p = await pendentes();
    out.soOOutro = p.includes(outro.id) && !p.includes(id);
    return out;
  });
  ok(b.ehFile && b.tipo === 'application/zip' && b.nome === b.nomeEsperado, `backup: arquivo ${b.nome} (application/zip)`);
  ok(b.arquivos.length === 7 && b.arquivos.includes('imovel.json'), `backup: 7 arquivos no zip, com imovel.json (${b.arquivos.length})`);
  ok(b.formato === 1 && b.geradoEm && b.imovel, 'backup: imovel.json com formato 1, geradoEm e o imóvel');
  ok(b.fachada, 'backup: fachada só com fotoId e tiradaEm (sem miniatura)');
  ok(b.ambientes === 'Fachada,Sala', `backup: ambientes (${b.ambientes})`);
  ok(b.fotosConferem, 'backup: fotos e miniaturas com os mesmos bytes do banco, hash igual, sem blob no JSON');
  ok(b.assinatura.codigo && b.assinatura.nomes && b.assinatura.fotos && b.assinatura.testemunha === null,
    'backup: assinatura com o mesmo código, nomes e fotos');
  ok(b.assinatura.caminhos === b.assinatura.caminhosEsperados && b.assinatura.png,
    'backup: assinaturas em assinaturas/<id>-<pessoa>.png com os mesmos bytes');
  ok(b.codigoRecalculado, 'backup: código da assinatura recalculado a partir do zip confere');
  ok(b.bancoIntacto, 'backup: o banco continua com as imagens');
  ok(b.antes && b.desdeIgual, 'sem backup: imóvel nunca copiado aparece, "desde" = criadoEm');
  ok(b.desdeBackup, 'sem backup: mudou depois do backup, "desde" = hora do último backup');
  ok(!b.depoisRegistrar && b.configBackups, 'registrarBackup tira o imóvel da lista e grava em config "backups"');
  ok(Object.keys(b.volta).length === 8 && Object.values(b.volta).every(Boolean), `cada mudança volta para "sem backup" (${JSON.stringify(b.volta)})`);
  ok(b.soOOutro, 'mudança num imóvel não afeta o backup de outro');

  // ---------- restaurar ----------
  // No celular de origem: monta o backup e versões adulteradas (imagens de teste feitas no canvas).
  const origem = await page.evaluate(async () => {
    const db = await import('/js/db.js');
    const { montarBackup } = await import('/js/backup.js');
    const { criarZip, lerZip } = await import('/js/zip.js');
    const { impressaoDigital } = await import('/js/foto.js');
    // JPEG de verdade (a restauração refaz a miniatura a partir da foto)
    const jpg = (n) => new Promise((res) => {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 200;
      const ctx = c.getContext('2d');
      ctx.fillStyle = `hsl(${(n * 47) % 360}, 70%, 50%)`;
      ctx.fillRect(0, 0, 320, 200);
      ctx.fillStyle = '#fff';
      ctx.fillRect(40 + n, 30, 80, 120);
      c.toBlob(res, 'image/jpeg', 0.8);
    });
    const png = (n) => new Blob([new Uint8Array(600 + n).map((_, i) => (i * 7 + n) & 255)], { type: 'image/png' });
    const processada = async (n) => { const foto = await jpg(n); return { foto, miniatura: await jpg(n + 50), hash: await impressaoDigital(foto) }; };
    const base64 = async (blob) => {
      const b = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return btoa(s);
    };

    const im = await db.criarImovel();
    const id = im.id;
    const imagemLoc = await jpg(12);
    await db.atualizarImovel(id, {
      endereco: 'Rua Restaurar, 2', estaca: '50', lado: 'LD', instrumentos: ['trena'], areasVistoriadas: ['sala'],
      areasObservacao: 'sem acesso ao quintal', distanciaOffset: 7.5,
      localizacao: { imagem: imagemLoc, hash: await impressaoDigital(imagemLoc), anexadaEm: new Date().toISOString() },
    });
    await db.definirFachada(id, await processada(10));
    const sala = await db.criarAmbiente(id, 'Sala');
    const f1 = await db.adicionarFoto(id, sala.id, await processada(11));
    await db.atualizarFoto(f1.id, { patologias: ['trinca'], local: 'parede', abertura: 0.5, intensidade: 'leve', descricao: 'teste' });
    const ids = (await db.listarFotosDoImovel(id)).map((f) => f.id);
    await db.gravarAssinatura(id, {
      tipo: 'ciencia', texto: 'termo de teste', inicio: new Date().toISOString(), idsFotosConferidas: ids,
      ocupante: { nome: 'Pessoa Teste', documento: '111', documentoTipo: 'RG', assinatura: png(5), foto: await jpg(13) },
      testemunha: { nome: 'Testemunha Teste', assinatura: png(6) },
      vistoriador: { nome: 'Vistoriador Teste', assinatura: png(7) },
    });
    const completo = await db.obterImovelCompleto(id);
    const arquivo = await montarBackup(id);
    const mapa = await lerZip(arquivo);
    const json = JSON.parse(new TextDecoder().decode(mapa.get('imovel.json')));

    // refaz o zip com o CRC certo, só com o conteúdo trocado (adulteração "caprichada")
    const adulterado = async (mudar) => {
      const m = new Map([...mapa].map(([k, v]) => [k, v.slice()]));
      const j = JSON.parse(new TextDecoder().decode(m.get('imovel.json')));
      await mudar(m, j);
      m.set('imovel.json', new TextEncoder().encode(JSON.stringify(j)));
      return base64(await criarZip([...m].map(([nome, dados]) => ({ nome, dados }))));
    };
    const trocada = 1; // segunda foto do imovel.json
    const idTrocada = json.fotos[trocada].id;
    // byte trocado sem refazer o CRC: o zip acusa dano
    const cru = new Uint8Array(await arquivo.arrayBuffer());
    cru[Math.floor(cru.length / 2)] ^= 0xff;
    const imagens = async (p) => ({ ...p, assinatura: await base64(p.assinatura), ...(p.foto && { foto: await base64(p.foto) }) });

    return {
      id,
      nome: arquivo.name,
      zip: await base64(arquivo),
      fotoTrocadaN: trocada + 1,
      fotoByte: await adulterado((m) => { m.get(`fotos/${idTrocada}.jpg`)[100] ^= 0xff; }),
      // troca a foto E o hash dela no JSON: a foto confere consigo, mas não é a que foi assinada
      fotoNaoAssinada: await adulterado(async (m, j) => {
        const b = m.get(`fotos/${idTrocada}.jpg`);
        b[100] ^= 0xff;
        j.fotos[trocada].hash = await impressaoDigital(new Blob([b]));
      }),
      pngByte: await adulterado((m, j) => { m.get(j.assinaturas[0].testemunha.assinatura)[50] ^= 0xff; }),
      fotoMoradorByte: await adulterado((m, j) => { m.get(j.assinaturas[0].ocupante.foto)[100] ^= 0xff; }),
      localizacaoByte: await adulterado((m, j) => { m.get(j.imovel.localizacao.arquivo)[100] ^= 0xff; }),
      // miniatura trocada por outra imagem (a miniatura não tem código de verificação)
      miniaturaTrocada: await adulterado(async (m, j) => {
        m.set(`miniaturas/${j.fotos[0].id}.jpg`, new Uint8Array(await (await jpg(99)).arrayBuffer()));
      }),
      idFotoMiniaturaTrocada: json.fotos[0].id,
      formato2: await adulterado((m, j) => { j.formato = 2; }),
      // JSON fora da forma do app (o que chegaria ao HTML sem conferir)
      forma: {
        status: await adulterado((m, j) => { j.imovel.status = '"><img src=x onerror=alert(1)>'; }),
        ambienteDesconhecido: await adulterado((m, j) => { j.fotos[0].ambienteId = 'AMB-que-nao-existe'; }),
        idComAspas: await adulterado((m, j) => { j.ambientes[0].id = 'AMB-1" onclick="x'; }),
        idComEspaco: await adulterado((m, j) => { j.assinaturas[0].id = 'ASS 1'; }),
        idImovel: await adulterado((m, j) => {
          j.imovel.id = 'IM-1<b>';
          for (const r of [...j.ambientes, ...j.fotos, ...j.assinaturas]) r.imovelId = j.imovel.id;
        }),
        outroImovel: await adulterado((m, j) => { j.fotos[0].imovelId = 'IM-999'; }),
        fachadaDesconhecida: await adulterado((m, j) => { j.imovel.fachada.fotoId = 'FOTO-que-nao-existe'; }),
        // ['ASS-1'] vira "ASS-1" num teste de expressão regular: o tipo também é conferido
        idEmArray: await adulterado((m, j) => { j.assinaturas[0].id = [j.assinaturas[0].id]; }),
        precisaoComHtml: await adulterado((m, j) => {
          j.imovel.gps = { lat: -1.44, lon: -48.47, precisao: '<img src=x onerror=alert(1)>', capturadoEm: j.imovel.criadoEm };
        }),
        patologiasTexto: await adulterado((m, j) => { j.fotos[1].patologias = '<b>trinca</b>'; }),
        nomeAmbienteNumero: await adulterado((m, j) => { j.ambientes[0].nome = 123; }),
      },
      danificado: await base64(new Blob([cru])),
      imovel: {
        ...completo.imovel,
        fachada: { ...completo.imovel.fachada, miniatura: null },
        localizacao: { ...completo.imovel.localizacao, imagem: null },
      },
      loc64: await base64(completo.imovel.localizacao.imagem),
      fachadaMini64: await base64(completo.imovel.fachada.miniatura),
      ambientes: completo.ambientes,
      fotos: await Promise.all(completo.fotos.map(async ({ blob, miniatura, ...f }) => (
        { ...f, blob64: await base64(blob), mini64: await base64(miniatura) }))),
      assinaturas: await Promise.all(completo.assinaturas.map(async (a) => ({
        ...a,
        ocupante: await imagens(a.ocupante),
        testemunha: await imagens(a.testemunha),
        vistoriador: await imagens(a.vistoriador),
      }))),
    };
  });

  // Celular novo: perfil limpo (outro contexto do navegador, sem nada gravado).
  const contexto = await browser.createBrowserContext();
  const novo = await contexto.newPage();
  const errosNovo = [];
  novo.on('pageerror', (e) => errosNovo.push(e.message));
  await novo.goto(base + 'manifest.json');
  const r2 = await novo.evaluate(async (o) => {
    const db = await import('/js/db.js');
    const { lerBackup, restaurarBackup, imoveisSemBackup } = await import('/js/backup.js');
    const { impressaoDigital } = await import('/js/foto.js');
    const { FOTO_ASSINADA } = await import('/js/dominio.js');
    const out = {};
    const deBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const arquivo = (s) => new File([deBase64(s)], o.nome, { type: 'application/zip' });
    const igual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const bytesDe = async (blob) => new Uint8Array(await blob.arrayBuffer());
    // JSON com chaves em ordem (para comparar registros)
    const canonico = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x));
    const porId = (lista) => [...lista].sort((a, b) => a.id.localeCompare(b.id));
    const erroDe = async (s) => { try { await lerBackup(arquivo(s)); return 'nao lancou'; } catch (e) { return e.message; } };

    out.erros = {
      fotoByte: await erroDe(o.fotoByte),
      pngByte: await erroDe(o.pngByte),
      fotoMoradorByte: await erroDe(o.fotoMoradorByte),
      localizacaoByte: await erroDe(o.localizacaoByte),
      fotoNaoAssinada: await erroDe(o.fotoNaoAssinada),
      formato2: await erroDe(o.formato2),
      danificado: await erroDe(o.danificado),
    };
    out.forma = {};
    for (const [k, s] of Object.entries(o.forma)) out.forma[k] = await erroDe(s);
    out.nadaGravado = (await db.listarImoveis()).length === 0;

    // miniatura trocada no arquivo: a restaurada é feita a partir da foto conferida
    const { miniaturaDaFoto } = await import('/js/foto.js');
    const lidoTrocado = await lerBackup(arquivo(o.miniaturaTrocada));
    const fTrocada = lidoTrocado.dados.fotos.find((f) => f.id === o.idFotoMiniaturaTrocada);
    const { lerZip } = await import('/js/zip.js');
    const adulterada = (await lerZip(arquivo(o.miniaturaTrocada))).get(`miniaturas/${o.idFotoMiniaturaTrocada}.jpg`);
    out.miniaturaRefeita = fTrocada.miniatura instanceof Blob && fTrocada.miniatura.type === 'image/jpeg'
      && !igual(await bytesDe(fTrocada.miniatura), adulterada)
      && igual(await bytesDe(fTrocada.miniatura), await bytesDe(await miniaturaDaFoto(fTrocada.blob)));

    const lido = await lerBackup(arquivo(o.zip));
    out.lido = lido.id === o.id && lido.atualizadoEm === o.imovel.atualizadoEm;
    await restaurarBackup(lido);
    const { imovel, ambientes, fotos, assinaturas } = await db.obterImovelCompleto(o.id);

    out.imovel = canonico({
      ...imovel, fachada: { ...imovel.fachada, miniatura: null }, localizacao: { ...imovel.localizacao, imagem: null },
    }) === canonico(o.imovel);
    out.localizacao = imovel.localizacao.imagem instanceof Blob
      && igual(await bytesDe(imovel.localizacao.imagem), deBase64(o.loc64));
    const fotoFachada = fotos.find((f) => f.id === imovel.fachada.fotoId);
    out.miniaturaFachada = imovel.fachada.miniatura instanceof Blob
      && igual(await bytesDe(imovel.fachada.miniatura), await bytesDe(await miniaturaDaFoto(fotoFachada.blob)))
      && !igual(await bytesDe(imovel.fachada.miniatura), deBase64(o.fachadaMini64));
    out.ambientes = canonico(porId(ambientes)) === canonico(porId(o.ambientes));
    out.fotos = fotos.length === o.fotos.length && (await Promise.all(o.fotos.map(async ({ blob64, mini64, ...orig }) => {
      const f = fotos.find((x) => x.id === orig.id);
      const { blob, miniatura, ...resto } = f;
      return canonico(resto) === canonico(orig)
        && igual(await bytesDe(blob), deBase64(blob64))
        && igual(await bytesDe(miniatura), await bytesDe(await miniaturaDaFoto(blob)))
        && (await impressaoDigital(blob)) === f.hash && blob.type === 'image/jpeg';
    }))).every(Boolean);
    const [a] = assinaturas;
    const [oa] = o.assinaturas;
    const pessoas = ['ocupante', 'testemunha', 'vistoriador'];
    const semImagens = (x) => ({ ...x, ...Object.fromEntries(pessoas.map((p) => [p, { ...x[p], assinatura: null, foto: null }])) });
    out.assinatura = assinaturas.length === 1
      && canonico(semImagens(a)) === canonico(semImagens(oa))
      && (await db.codigoDaAssinatura(a)) === oa.codigo
      && pessoas.every((p) => a[p].assinatura.type === 'image/png')
      && (await Promise.all(pessoas.map(async (p) => igual(await bytesDe(a[p].assinatura), deBase64(oa[p].assinatura)))))
        .every(Boolean);
    out.fotoMorador = a.ocupante.foto instanceof Blob && a.ocupante.documentoTipo === 'RG'
      && igual(await bytesDe(a.ocupante.foto), deBase64(oa.ocupante.foto));
    try { await db.excluirFoto(fotos[0].id); out.trava = 'apagou'; } catch (e) { out.trava = e.message === FOTO_ASSINADA; }
    out.semPendencia = !(await imoveisSemBackup()).some((p) => p.id === o.id);

    // a numeração continua depois do restaurado
    out.proximo = (await db.criarImovel()).id === db.formatarId(Number(o.id.slice(3)) + 1);

    // restaurar de novo por cima: o que foi feito depois some, volta tudo como no backup
    await db.criarAmbiente(o.id, 'Quarto a mais');
    await db.atualizarImovel(o.id, { endereco: 'Mudou' });
    await restaurarBackup(await lerBackup(arquivo(o.zip)));
    const de2 = await db.obterImovelCompleto(o.id);
    out.substituiu = de2.ambientes.length === o.ambientes.length && de2.imovel.endereco === o.imovel.endereco
      && de2.fotos.length === o.fotos.length && de2.assinaturas.length === 1
      && de2.imovel.atualizadoEm === o.imovel.atualizadoEm;
    return out;
  }, origem);
  await contexto.close();

  const nome = origem.nome;
  ok(r2.erros.fotoByte === `${nome}: a foto ${origem.fotoTrocadaN} não confere com o código de verificação.`,
    `restaurar: foto com byte trocado é recusada (${r2.erros.fotoByte})`);
  ok(r2.erros.pngByte === `${nome}: a assinatura 1 não confere com o código de verificação.`,
    `restaurar: PNG de assinatura trocado é recusado (${r2.erros.pngByte})`);
  ok(r2.erros.fotoNaoAssinada === `${nome}: a foto ${origem.fotoTrocadaN} não é a mesma que foi assinada.`,
    `restaurar: foto e hash trocados juntos são recusados pela assinatura (${r2.erros.fotoNaoAssinada})`);
  ok(r2.erros.fotoMoradorByte === `${nome}: a assinatura 1 não confere com o código de verificação.`,
    `restaurar: foto do morador trocada é recusada pela assinatura (${r2.erros.fotoMoradorByte})`);
  ok(r2.erros.localizacaoByte === `${nome}: a imagem de localização não confere com o código de verificação.`,
    `restaurar: imagem de localização trocada é recusada (${r2.erros.localizacaoByte})`);
  ok(r2.erros.formato2 === `${nome}: este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.`,
    `restaurar: formato desconhecido é recusado (${r2.erros.formato2})`);
  ok(r2.erros.danificado === `${nome}: Arquivo de backup danificado.`, `restaurar: zip danificado (${r2.erros.danificado})`);
  ok(Object.keys(r2.forma).length === 11
    && Object.values(r2.forma).every((m) => m === `${nome}: Este arquivo não foi feito pelo app.`),
  `restaurar: status com HTML, foto em ambiente desconhecido, ids com aspas/espaço/em lista, id do imóvel fora do padrão, registro de outro imóvel, fachada desconhecida, precisão do GPS com HTML, patologias em texto e nome de ambiente em número são recusados (${JSON.stringify(r2.forma)})`);
  ok(r2.miniaturaRefeita, 'restaurar: miniatura trocada no arquivo é ignorada; a restaurada é feita a partir da foto');
  ok(r2.nadaGravado,'restaurar: arquivo recusado não grava nada');
  ok(r2.lido, 'lerBackup devolve id e atualizadoEm do backup');
  ok(r2.imovel, 'restaurar: imóvel igual ao original (inclusive atualizadoEm)');
  ok(r2.miniaturaFachada, 'restaurar: miniatura da fachada refeita a partir da foto conferida');
  ok(r2.ambientes, 'restaurar: ambientes iguais');
  ok(r2.fotos, 'restaurar: fotos byte a byte, ids, horas e hash iguais; miniaturas refeitas a partir das fotos');
  ok(r2.assinatura, 'restaurar: assinatura igual, PNG byte a byte, codigoDaAssinatura confere');
  ok(r2.localizacao, 'restaurar: imagem de localização byte a byte');
  ok(r2.fotoMorador, 'restaurar: foto do morador byte a byte e tipo de documento');
  ok(r2.trava === true, `restaurar: foto assinada continua sem poder ser apagada (${r2.trava})`);
  ok(r2.semPendencia, 'restaurar conta como backup feito');
  ok(r2.proximo, 'restaurar: numeração continua depois do imóvel restaurado');
  ok(r2.substituiu, 'restaurar por cima: volta tudo como no backup');
  ok(errosNovo.length === 0, 'restaurar: sem erros no celular novo' + (errosNovo.length ? `: ${errosNovo.join(' | ')}` : ''));
}
