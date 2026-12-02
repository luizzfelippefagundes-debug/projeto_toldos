import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { excluirComHistorico } from "@/lib/historico-exclusoes"
import { garantirColunasLancamentos } from "@/lib/migracoes"
import { enviarReciboLancamento, type ResultadoRecibo } from "@/lib/recibo-whatsapp"
import type { LancamentoFinanceiro } from "@/lib/types"

// Recebimento marcado como pago agora (não uma baixa retroativa de parcelas
// antigas, que usa a data do vencimento): esse é o que gera recibo automático.
const JANELA_RECIBO_MS = 36 * 60 * 60 * 1000

type BodyPutLancamento = LancamentoFinanceiro & {
  // Quando um orçamento com Entrada + Restante é quitado de uma vez só, a
  // primeira parcela passa suprimirReciboAutomatico=true para o cliente
  // receber um único recibo consolidado de quitação (em vez de 2 PDFs seguidos).
  suprimirReciboAutomatico?: boolean
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const b: BodyPutLancamento = await req.json()
  await garantirColunasLancamentos()
  const sql = getSql()

  // O subselect com FOR UPDATE lê o status anterior e trava a linha na mesma
  // instrução: dois PUTs simultâneos não conseguem os dois ver "pendente".
  const linhas = await sql`
    UPDATE lancamentos_financeiros AS l SET
      descricao=${b.descricao}, tipo=${b.tipo}, categoria=${b.categoria},
      valor=${b.valor}, vencimento=${b.vencimento}, status=${b.status},
      pago_em=${b.pagoEm ?? null}, origem=${b.origem}, origem_id=${b.origemId ?? null},
      criado_em=${b.criadoEm}, cliente_id=${b.clienteId ?? null},
      forma_pagamento=${b.formaPagamento ?? null}, numero_boleto=${b.numeroBoleto ?? null},
      parcela=${b.parcela ?? null},
      pessoal=${b.pessoal === true},
      despesa_fixa=${b.despesaFixa === true},
      observacoes=${b.observacoes ?? null},
      pix_copia_cola=${b.pixCopiaECola ?? null}
    FROM (SELECT id, status, recibo_enviado_em FROM lancamentos_financeiros WHERE id=${id} FOR UPDATE) AS antes
    WHERE l.id = antes.id
    RETURNING antes.status AS status_anterior, antes.recibo_enviado_em AS recibo_anterior
  `

  const virouPago = linhas.length > 0 && linhas[0].status_anterior !== "pago" && b.status === "pago"
  const reciboJaEnviado = Boolean(linhas[0]?.recibo_anterior)
  const pagoAgora = b.pagoEm ? Date.now() - new Date(b.pagoEm).getTime() < JANELA_RECIBO_MS : false
  let reciboWhatsapp: ResultadoRecibo | undefined
  let reciboEnviadoEm: string | undefined = linhas[0]?.recibo_anterior
    ? String(linhas[0].recibo_anterior)
    : b.reciboEnviadoEm

  if (virouPago && pagoAgora && b.tipo === "receita" && !b.suprimirReciboAutomatico && !reciboJaEnviado) {
    // Trava atômica no banco: garante que apenas UMA requisição serverless
    // consiga reivindicar o envio automático deste recibo (zero duplicidade).
    const agoraIso = new Date().toISOString()
    const claim = await sql`
      UPDATE lancamentos_financeiros
      SET recibo_enviado_em = ${agoraIso}
      WHERE id = ${id} AND recibo_enviado_em IS NULL
      RETURNING id
    `

    if (claim.length > 0) {
      try {
        reciboWhatsapp = await enviarReciboLancamento(id, undefined, { jaReivindicado: true })
      } catch (err: any) {
        console.error("[lancamentos] falha no recibo automático:", err)
        reciboWhatsapp = { ok: false, status: 500, erro: err?.message || String(err) }
      }

      if (reciboWhatsapp.ok) {
        reciboEnviadoEm = agoraIso
      } else {
        // Libera a trava apenas se o envio realmente falhou
        await sql`
          UPDATE lancamentos_financeiros
          SET recibo_enviado_em = NULL
          WHERE id = ${id} AND recibo_enviado_em = ${agoraIso}
        `.catch(() => {})
        console.error("[lancamentos] recibo automático não enviado:", id, reciboWhatsapp.erro)
      }
    }
  }

  const { suprimirReciboAutomatico: _ignorar, ...lancamentoLimpo } = b
  const resposta = {
    ...lancamentoLimpo,
    ...(reciboEnviadoEm ? { reciboEnviadoEm } : {}),
    ...(reciboWhatsapp ? { reciboWhatsapp } : {}),
  }

  return NextResponse.json(resposta)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await excluirComHistorico("lancamentos_financeiros", id)
  return new NextResponse(null, { status: 204 })
}
