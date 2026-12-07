// Dados fixos desta obra, usados no laudo (o app serve só a esta obra; sem tela de configuração).

export const OBRA = {
  nome: 'Macrodrenagem e Duplicação da Avenida Bernardo Sayão – Fase III e execução do sistema de '
    + 'comportas da Sub-bacia 2 — Belém/PA',
  contratante: 'Município de Belém — PROMABEN (CE nº 07/2026)',
  consorcio: {
    nome: 'Consórcio Bernardo Sayão',
    cnpj: '70.098.809/0001-83',
    endereco: 'Av. Júlio César, 65 — Souza — Belém/PA — CEP 66.613-010',
    telefone: '(91) 3131-9800',
  },
};

export const LOGO_URL = 'img/logo-cbs.png';

// Textos padrão do laudo — revisados no "Laudo de vistoria.docx" (pasta 08_OBRA, 2026-12-07).
// Trechos entre **asteriscos** saem em negrito.
export const TEXTOS = {
  objetivo: 'O presente laudo registra o estado de conservação do imóvel **antes do início** das obras de '
    + 'macrodrenagem e duplicação da Av. Bernardo Sayão – Fase III, para servir de referência em eventuais '
    + 'reclamações de danos atribuídos à obra, como vibração, escavação e rebaixamento do lençol freático.',

  fundamentacao: '**Fundamentação legal.** Este laudo é elaborado como prova pré-constituída, nos termos do '
    + 'art. 381, I e III, do Código de Processo Civil, que admite a produção antecipada de prova para fixar fatos '
    + 'antes de eventual ação e para justificar ou evitar demanda. Os fatos aqui registrados poderão servir de '
    + 'referência para apurar, se for o caso, a responsabilidade civil por ato ilícito e dever de reparar o dano '
    + '(arts. 186 e 927 do Código Civil) e por abuso de direito no exercício de atividade de obra (art. 187 do '
    + 'Código Civil). Aplica-se também o art. 1.277 do Código Civil, que trata das interferências prejudiciais à '
    + 'segurança, ao sossego e à saúde da vizinhança.',

  normas: '**Normas técnicas.** A vistoria segue a ABNT NBR 13752:1996, que define método, registro e conclusão '
    + 'em perícias de engenharia na construção civil. O estado de conservação é classificado conforme a ABNT NBR '
    + '16747:2020, sobre inspeção predial, e o desempenho esperado dos sistemas é referido à ABNT NBR 15575, sobre '
    + 'o desempenho de edificações habitacionais. A ABNT NBR 5674, sobre manutenção de edificações, é usada para '
    + 'separar o desgaste normal da falha de manutenção. As anomalias de revestimento seguem a ABNT NBR '
    + '13749:2013, as de infiltração e umidade seguem a ABNT NBR 9575:2010, e as de elementos de concreto seguem '
    + 'a ABNT NBR 6118:2023.',

  conceitos: '**Conceitos adotados.** Vistoria cautelar é o registro do estado de imóvel vizinho antes da obra, '
    + 'para comparação posterior. Prova pré-constituída é a prova produzida antes do litígio. Nexo de causalidade '
    + 'é o vínculo entre a obra e o dano: este laudo registra fatos, e a causa depende de análise complementar. '
    + 'Dano emergente é o prejuízo efetivo e comprovado, como o custo de reparo de uma parede. Pelo ônus da prova '
    + '(CPC, art. 373), quem alega um fato deve prová-lo. Assistente técnico é o profissional indicado por uma das '
    + 'partes para acompanhar a perícia (CPC, art. 465, § 1º). O contraditório, garantido pela Constituição '
    + '(art. 5º, LV), dá à parte contrária o direito de conhecer o laudo e apresentar objeções. Pela boa-fé '
    + 'objetiva, o registro deve anotar todas as anomalias visíveis, sem omissão.',

  /** @param {'ciencia'|'recusa'|null} tipo tipo do termo assinado (null = ainda não assinado) */
  metodo(tipo) {
    const base = 'Vistoria visual, sem ensaios destrutivos, conforme a ABNT NBR 13752. Cada ambiente é '
      + 'fotografado. No momento em que entra no aplicativo, cada foto recebe um carimbo com o número do imóvel, '
      + 'a data e hora e as coordenadas GPS (quando capturadas), e um código de verificação SHA-256, que comprova '
      + 'que a imagem não foi alterada depois da captura.';
    if (tipo === 'ciencia') return `${base} O ocupante acompanhou a vistoria e conferiu as fotos antes de assinar o termo (item 9).`;
    if (tipo === 'recusa') return `${base} O ocupante recusou a vistoria; a recusa foi registrada no termo do item 9, com testemunha.`;
    return `${base} O termo do item 9 ainda não foi assinado.`;
  },

  escala: 'O estado geral segue a escala da NBR 16747. A intensidade de cada patologia é classificada como '
    + 'leve, moderada ou grave, pela natureza da anomalia (estética, superficial ou com possível comprometimento).',

  /** @param {{ conservacao: string, comPatologias: boolean, tipo: 'ciencia'|'recusa'|null }} p */
  conclusao({ conservacao, comPatologias, tipo }) {
    const ressalva = 'Este laudo registra a situação existente e não avalia causas, não estabelece '
      + 'responsabilidade e não substitui perícia judicial.';
    if (tipo === 'recusa') {
      return 'O ocupante recusou a vistoria. Este laudo registra apenas o que pôde ser observado e '
        + `fotografado, **antes do início das obras**. ${ressalva}`;
    }
    const estado = conservacao
      ? `apresentava estado de conservação **${conservacao.toUpperCase()}**`
      : 'foi registrado conforme as fotos';
    const patologias = comPatologias
      ? ', com as patologias descritas no item 6, todas **anteriores ao início das obras**'
      : ', sem patologias aparentes nas fotos registradas';
    return `Na data desta vistoria, o imóvel ${estado}${patologias}. ${ressalva}`;
  },

  /** Itens da seção 8 (Limitações e declaração do vistoriador). */
  limitacoes: [
    'A vistoria é visual e limitada ao acesso concedido pelo ocupante e às condições visíveis no dia.',
    'Fundações, instalações embutidas e a parte interna da cobertura não foram verificadas.',
    'O vistoriador declara não ter interesse no resultado da obra nem vínculo com as partes, e atua com '
      + 'imparcialidade (CPC, art. 466).',
    'Os registros valem para o estado na data da vistoria. Alterações posteriores não são cobertas.',
    'Qualquer parte interessada pode solicitar os arquivos originais das fotos, com o código SHA-256 para '
      + 'conferência.',
  ],

  termoCiencia: 'O ocupante declara ter acompanhado a vistoria, recebido cópia deste laudo e tido oportunidade '
    + 'de apresentar observações e fotografias próprias.',

  recebimento: 'Declaro ter recebido este laudo de vistoria cautelar.',

  localizacao: 'Abaixo apresentamos a foto georreferenciada com coordenadas para verificação da localização do '
    + 'imóvel em relação ao projeto. A distância ao offset é a menor distância entre o ponto do imóvel, dado pelas '
    + 'coordenadas da foto, e a linha do eixo de projeto, medida perpendicularmente ao eixo na mesma projeção.',
};
