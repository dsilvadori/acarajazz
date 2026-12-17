/**
 * POST /api/encomendas: grava o pedido da página /encomendas-fim-de-ano.
 * A página manda o pedido aqui e, ao mesmo tempo, abre o WhatsApp com a mensagem pronta.
 * O total é recalculado a partir de src/data/encomendas.ts; o que o navegador manda de preço é ignorado.
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { CODIGO_REGEX, ENCOMENDAS, conferirPedido, dataCurta, formatarReais, hojeSaoPaulo, type LinhaPedido } from '../../data/encomendas';
import { avisarEquipe, normalizarWhatsapp } from '../../lib/leads';

const erro = (mensagem: string, status = 400) => Response.json({ ok: false, erro: mensagem }, { status });

export const POST: APIRoute = async ({ request }) => {
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!corpo) return erro('Pedido inválido.');
  const texto = (k: string, max = 200) => String(corpo[k] ?? '').trim().slice(0, max);

  // Armadilha para robôs: campo invisível que pessoas não preenchem
  if (texto('empresa')) return Response.json({ ok: true });

  const codigo = texto('codigo');
  const nome = texto('nome', 120);
  const whatsapp = normalizarWhatsapp(texto('whatsapp'));
  const retirada = texto('retirada');
  const observacoes = texto('observacoes', 1000);
  const conferido = conferirPedido(corpo.itens as LinhaPedido[]);

  if (!CODIGO_REGEX.test(codigo)) return erro('Código inválido.');
  if (nome.length < 2) return erro('Informe o nome.');
  if (!whatsapp) return erro('Informe um WhatsApp com DDD.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retirada) || retirada < hojeSaoPaulo()) return erro('Data de retirada inválida.');
  if (!conferido) return erro('Itens inválidos.');

  // Limite simples contra envios repetidos do mesmo número
  const recentes = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM encomendas WHERE whatsapp = ?1 AND criado_em > datetime('now', '-1 hour')`,
  )
    .bind(whatsapp)
    .first<{ n: number }>();
  if ((recentes?.n ?? 0) >= 5) return erro('Muitos pedidos seguidos. Fale com a gente pelo WhatsApp.', 429);

  const origem = texto('origem', 500) || request.headers.get('referer');
  const { meta } = await env.DB.prepare(
    `INSERT OR IGNORE INTO encomendas (codigo, campanha, nome, whatsapp, retirada, itens, total, observacoes, origem)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
  )
    .bind(codigo, ENCOMENDAS.campanha, nome, whatsapp, retirada, JSON.stringify(conferido.linhas), conferido.total, observacoes || null, origem)
    .run();

  if (meta.changes) {
    await avisarEquipe(`🎁 Nova encomenda ${codigo}: ${formatarReais(conferido.total)} para ${dataCurta(retirada)}`, [
      ['Pedido', codigo],
      ['Nome', nome],
      ['WhatsApp', whatsapp],
      ['Retirada', dataCurta(retirada)],
      ['Itens', conferido.linhas.map((l) => `${l.quantidade} ${l.nome} · ${formatarReais(l.subtotal)}`).join('\n')],
      ['Total', formatarReais(conferido.total)],
      ['Observações', observacoes || '—'],
    ]);
  }

  return Response.json({ ok: true, codigo }, { status: 201 });
};
