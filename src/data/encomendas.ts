/**
 * Encomendas de Fim de Ano 2026 (post do Instagram Dg_OWDmhRMR).
 * Fonte única: a página /encomendas-fim-de-ano, a API /api/encomendas e o painel usam este arquivo.
 * A API recalcula o total daqui, então mudar um preço aqui muda em todo lugar.
 */

export interface ItemEncomenda {
  id: string;
  nome: string;
  /** Detalhe que aparece embaixo do nome (ex.: "1 kg", o que vem no kit). */
  desc?: string;
  /** Preço em reais: por unidade, ou por kg quando `porKg`. */
  preco: number;
  /** Vendido por peso, de 500 g em 500 g. A quantidade (`qtd`) conta meios quilos. */
  porKg?: boolean;
}

export interface CategoriaEncomenda {
  id: string;
  titulo: string;
  subtitulo: string;
  /** Cor da bolinha do título, como no post (fitinhas do Bonfim). */
  cor: 'amarela' | 'azul' | 'vermelha';
  itens: ItemEncomenda[];
}

export const ENCOMENDAS = {
  campanha: 'fim-de-ano-2026',
  titulo: 'Encomendas de Fim de Ano',
  /** Primeiro dia que o cliente pode escolher para retirar, a partir de hoje. */
  antecedenciaDias: 2,
} as const;

export const CATEGORIAS: CategoriaEncomenda[] = [
  {
    id: 'congelados',
    titulo: 'Congelados',
    subtitulo: 'Para levar, guardar no freezer e servir quando quiser.',
    cor: 'amarela',
    itens: [
      { id: 'vatapa', nome: 'Vatapá', desc: '1 kg', preco: 80 },
      { id: 'caruru', nome: 'Caruru', desc: '1 kg', preco: 85 },
      { id: 'bolinhos-100', nome: '100 bolinhos de acarajé', preco: 200 },
      { id: 'camarao-seco', nome: 'Camarão seco refogado', desc: '1 kg', preco: 150 },
    ],
  },
  {
    id: 'kits',
    titulo: 'Kits completos',
    subtitulo: 'O acarajé de casa, com tudo que vai dentro.',
    cor: 'azul',
    itens: [
      { id: 'kit-wagner-moura', nome: 'Kit Wagner Moura', desc: '15 bolinhos de acarajé + recheios com o dobro de vatapá', preco: 90 },
      { id: 'kit-lazaro-ramos', nome: 'Kit Lázaro Ramos', desc: '10 bolinhos de acarajé + 5 mini abarás', preco: 110 },
    ],
  },
  {
    id: 'especiais',
    titulo: 'Pratos especiais',
    subtitulo: 'Prontos para servir. Preço por kg, escolha de 500 g em 500 g.',
    cor: 'vermelha',
    itens: [
      { id: 'salpicao', nome: 'Salpicão de carne de sol artesanal', preco: 125, porKg: true },
      { id: 'bacalhoada', nome: 'Bacalhoada', preco: 264, porKg: true },
    ],
  },
];

const ITENS = new Map(CATEGORIAS.flatMap((c) => c.itens.map((i) => [i.id, i] as const)));
export const buscarItem = (id: string) => ITENS.get(id);

/* ---------- Pedido ---------- */

export interface LinhaPedido {
  id: string;
  /** Unidades, ou meios quilos quando o item é `porKg`. */
  qtd: number;
}

export interface LinhaConferida {
  id: string;
  nome: string;
  qtd: number;
  /** "2×" ou "1,5 kg" */
  quantidade: string;
  unitario: number;
  subtotal: number;
}

/** Quantidade legível: "2×" para unidades, "1,5 kg" para itens por peso. */
export function quantidadeTexto(item: ItemEncomenda, qtd: number) {
  return item.porKg ? `${(qtd / 2).toLocaleString('pt-BR')} kg` : `${qtd}×`;
}

/** Nome completo na linha do pedido: "Vatapá (1 kg)". */
export const nomeNoPedido = (item: ItemEncomenda) => (item.desc && !item.id.startsWith('kit-') ? `${item.nome} (${item.desc})` : item.nome);

/** Confere as linhas contra o cardápio e recalcula os preços. Null se alguma linha for inválida. */
export function conferirPedido(linhas: LinhaPedido[]): { linhas: LinhaConferida[]; total: number } | null {
  if (!Array.isArray(linhas) || linhas.length === 0 || linhas.length > 20) return null;
  const vistos = new Set<string>();
  const conferidas: LinhaConferida[] = [];
  for (const linha of linhas) {
    const item = ITENS.get(String(linha?.id));
    const qtd = Number(linha?.qtd);
    if (!item || vistos.has(item.id) || !Number.isInteger(qtd) || qtd < 1 || qtd > 100) return null;
    vistos.add(item.id);
    const subtotal = item.porKg ? (item.preco * qtd) / 2 : item.preco * qtd;
    conferidas.push({ id: item.id, nome: nomeNoPedido(item), qtd, quantidade: quantidadeTexto(item, qtd), unitario: item.preco, subtotal });
  }
  return { linhas: conferidas, total: conferidas.reduce((s, l) => s + l.subtotal, 0) };
}

/* ---------- Código, datas e valores ---------- */

export const CODIGO_REGEX = /^AJ-[A-HJ-NP-Z2-9]{5}$/;

export function gerarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const sorteio = crypto.getRandomValues(new Uint8Array(5));
  return 'AJ-' + [...sorteio].map((n) => letras[n % letras.length]).join('');
}

/** AAAA-MM-DD de hoje em São Paulo, no navegador ou no Worker. */
export const hojeSaoPaulo = (agora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso: string, dias: number) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** 2026-12-23 → "qua., 23/12" */
export function dataCurta(iso: string) {
  const d = new Date(iso + 'T12:00:00Z');
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  return `${semana} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const reaisCentavos = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

/** R$ 80, ou R$ 62,50 quando há centavos. */
export const formatarReais = (valor: number) =>
  (Number.isInteger(valor) ? reais : reaisCentavos).format(valor).replace(/\u00a0/g, ' ');

/* ---------- Mensagem do WhatsApp ---------- */

export interface DadosMensagem {
  codigo: string;
  nome: string;
  retirada: string; // AAAA-MM-DD
  linhas: LinhaConferida[];
  total: number;
  observacoes?: string;
}

export function mensagemEncomenda(p: DadosMensagem) {
  const texto = [
    'Olá, Acarajazz! Quero fazer uma encomenda de fim de ano 🧡',
    '',
    `*Pedido ${p.codigo}*`,
    `Nome: ${p.nome}`,
    `Retirada: ${dataCurta(p.retirada)}`,
    '',
    ...p.linhas.map((l) => `• ${l.quantidade} ${l.nome} · ${formatarReais(l.subtotal)}`),
    '',
    `*Total: ${formatarReais(p.total)}*`,
  ];
  if (p.observacoes) texto.push('', `Observações: ${p.observacoes}`);
  texto.push('', 'Podem confirmar a disponibilidade e a retirada?');
  return texto.join('\n');
}
