/** Encomendas de fim de ano no banco (tabela `encomendas`): usadas pela API e pelo painel. */
import { env } from 'cloudflare:workers';
import type { LinhaConferida } from '../data/encomendas';

export const STATUS_ENCOMENDA = {
  novo: 'Novo',
  confirmado: 'Confirmado',
  pronto: 'Pronto',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
} as const;
export type StatusEncomenda = keyof typeof STATUS_ENCOMENDA;
export const ehStatusEncomenda = (s: string): s is StatusEncomenda => s in STATUS_ENCOMENDA;

/** Encomendas que ainda vão ser produzidas ou retiradas. */
export const EM_ABERTO: StatusEncomenda[] = ['novo', 'confirmado', 'pronto'];

export interface Encomenda {
  id: number;
  codigo: string;
  campanha: string;
  nome: string;
  whatsapp: string;
  retirada: string;
  itens: string;
  total: number;
  observacoes: string | null;
  status: StatusEncomenda;
  pago: number;
  notas: string | null;
  origem: string | null;
  criado_em: string;
  atualizado_em: string;
}

export function lerItens(e: Pick<Encomenda, 'itens'>): LinhaConferida[] {
  try {
    const itens = JSON.parse(e.itens);
    return Array.isArray(itens) ? itens : [];
  } catch {
    return [];
  }
}

export interface FiltrosEncomenda {
  /** Um status, "abertas" (novo, confirmado, pronto) ou vazio para todas. */
  status?: StatusEncomenda | 'abertas';
  retirada?: string;
  busca?: string;
}

export async function listarEncomendas(f: FiltrosEncomenda = {}, limite = 500): Promise<Encomenda[]> {
  const cond: string[] = [];
  const args: unknown[] = [];
  if (f.status === 'abertas') cond.push(`status IN (${EM_ABERTO.map((s) => `'${s}'`).join(', ')})`);
  else if (f.status) { args.push(f.status); cond.push(`status = ?${args.length}`); }
  if (f.retirada) { args.push(f.retirada); cond.push(`retirada = ?${args.length}`); }
  if (f.busca) {
    args.push(`%${f.busca}%`);
    const n = args.length;
    cond.push(`(nome LIKE ?${n} OR whatsapp LIKE ?${n} OR codigo LIKE ?${n} OR itens LIKE ?${n})`);
  }
  const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
  const { results } = await env.DB.prepare(`SELECT * FROM encomendas ${where} ORDER BY retirada ASC, criado_em ASC LIMIT ${limite}`)
    .bind(...args)
    .all<Encomenda>();
  return results;
}

export const buscarEncomenda = (id: number) => env.DB.prepare('SELECT * FROM encomendas WHERE id = ?1').bind(id).first<Encomenda>();

export async function atualizarEncomenda(id: number, d: { status: StatusEncomenda; pago: boolean; retirada: string; notas: string }) {
  await env.DB.prepare(
    `UPDATE encomendas SET status = ?2, pago = ?3, retirada = ?4, notas = ?5, atualizado_em = datetime('now') WHERE id = ?1`,
  )
    .bind(id, d.status, d.pago ? 1 : 0, d.retirada, d.notas || null)
    .run();
}

export async function mudarStatusEncomenda(id: number, status: StatusEncomenda) {
  await env.DB.prepare(`UPDATE encomendas SET status = ?2, atualizado_em = datetime('now') WHERE id = ?1`).bind(id, status).run();
}

export const excluirEncomenda = (id: number) => env.DB.prepare('DELETE FROM encomendas WHERE id = ?1').bind(id).run();

/** Contagem por status, para o resumo do painel. */
export async function contarEncomendas() {
  const { results } = await env.DB.prepare('SELECT status, COUNT(*) AS n, SUM(total) AS valor FROM encomendas GROUP BY status').all<{
    status: StatusEncomenda;
    n: number;
    valor: number;
  }>();
  const por = Object.fromEntries(results.map((r) => [r.status, r])) as Partial<Record<StatusEncomenda, { n: number; valor: number }>>;
  const n = (s: StatusEncomenda) => por[s]?.n ?? 0;
  return {
    novas: n('novo'),
    abertas: EM_ABERTO.reduce((s, st) => s + n(st), 0),
    valorAberto: EM_ABERTO.reduce((s, st) => s + (por[st]?.valor ?? 0), 0),
  };
}

/** Total de cada item a produzir, somando as encomendas da lista. */
export function somarProducao(encomendas: Encomenda[]) {
  const soma = new Map<string, { nome: string; qtd: number; porKg: boolean }>();
  for (const e of encomendas) {
    for (const l of lerItens(e)) {
      const porKg = l.quantidade.endsWith('kg');
      const atual = soma.get(l.id) ?? { nome: l.nome, qtd: 0, porKg };
      atual.qtd += l.qtd;
      soma.set(l.id, atual);
    }
  }
  return [...soma.values()].map((s) => ({
    nome: s.nome,
    quantidade: s.porKg ? `${(s.qtd / 2).toLocaleString('pt-BR')} kg` : String(s.qtd),
  }));
}
