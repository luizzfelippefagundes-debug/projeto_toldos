import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { excluirComHistorico } from "@/lib/historico-exclusoes"
import { garantirColunasLancamentos } from "@/lib/migracoes"
import { enviarReciboLancamento, type ResultadoRecibo } from "@/lib/recibo-whatsapp"
import type { LancamentoFinanceiro } from "@/lib/types"

// Gerar o PDF do recibo e mandá-lo pelo WhatsApp passa do limite padrão de
// execução: sem isto a função é cortada no meio do envio.
export const maxDuration = 60

// Recebimento marcado como pago agora (não uma baixa retroativa de parcelas
// antigas, que usa a data do vencimento): esse é o que gera recibo automático.
const JANELA_RECIBO_MS = 36 * 60 * 60 * 1000

type BodyPutLancamento = LancamentoFinanceiro & {
  // Quando um orçamento com Entrada + Restante é quitado de uma vez só, a
  // primeira parcela passa suprimirReciboAutomatico=true para o cliente
  // receber um único recibo consolidado de quitação (em vez de 2 PDFs seguidos).
  suprimirReciboAutomatico?: boolean
  // Estorno explícito. Sem esta flag, um recebimento já pago NUNCA volta para
  // "pendente": o PUT carrega o lançamento inteiro montado a partir do que
  // estava na tela, então um salvamento colateral (ajustar o valor da parcela
  // irmã, salvar um formulário aberto antes da baixa) desfazia a baixa em
  // silêncio. Como isso também destravava o recibo, o cliente recebia o mesmo
  // PDF de novo na baixa seguinte — foi o que aconteceu no orçamento #10028.
  reabrirPagamento?: boolean
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const b: BodyPutLancamento = await req.json()
  await garantirColunasLancamentos()
  const sql = getSql()

  // Este PUT quer deixar o lançamento em algo que não é "pago" sem pedir
  // estorno: então ele não pode desfazer uma baixa já gravada. A decisão fica
  // no CASE, junto da trava, para valer mesmo contra um PUT simultâneo.
  const manterPagamento = b.status !== "pago" && b.reabrirPagamento !== true

  // O subselect com FOR UPDATE lê o status anterior e trava a linha na mesma
  // instrução: dois PUTs simultâneos não conseguem os dois ver "pendente".
  const linhas = await sql`
    UPDATE lancamentos_financeiros AS l SET
      descricao=${b.descricao}, tipo=${b.tipo}, categoria=${b.categoria},
      valor=${b.valor}, vencimento=${b.vencimento},
      status=CASE WHEN ${manterPagamento} AND antes.status = 'pago'
                  THEN antes.status ELSE ${b.status} END,
      pago_em=CASE WHEN ${manterPagamento} AND antes.status = 'pago'
                   THEN l.pago_em ELSE ${b.pagoEm ?? null} END,
      origem=${b.origem}, origem_id=${b.origemId ?? null},
      criado_em=${b.criadoEm}, cliente_id=${b.clienteId ?? null},
      forma_pagamento=${b.formaPagamento ?? null}, numero_boleto=${b.numeroBoleto ?? null},
      parcela=${b.parcela ?? null},
      pessoal=${b.pessoal === true},
      despesa_fixa=${b.despesaFixa === true},
      observacoes=${b.observacoes ?? null},
      pix_copia_cola=${b.pixCopiaECola ?? null}
    FROM (SELECT id, status, recibo_enviado_em FROM lancamentos_financeiros WHERE id=${id} FOR UPDATE) AS antes
    WHERE l.id = antes.id
    RETURNING antes.status AS status_anterior, antes.recibo_enviado_em AS recibo_anterior,
              l.status AS status_atual, l.pago_em AS pago_em_atual
  `

  // O que de fato ficou gravado (pode diferir do pedido quando a baixa foi
  // preservada). A tela sincroniza por este valor em vez do palpite otimista.
  const statusGravado = (linhas[0]?.status_atual as LancamentoFinanceiro["status"]) ?? b.status
  const pagoEmGravado = linhas[0]?.pago_em_atual ? String(linhas[0].pago_em_atual) : undefined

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
        // Só devolve a trava quando é CERTO que nada saiu: erro de dados, antes
        // de falar com o WhatsApp (cliente sem telefone, lançamento sumiu).
        // Num timeout ou erro de rede a mensagem pode já ter chegado ao
        // cliente, e liberar a trava aqui era o que mandava o mesmo recibo de
        // novo na baixa seguinte. Nesse caso a trava fica de pé e a pessoa
        // reenvia pelo botão "Enviar recibo no WhatsApp" se precisar.
        const nadaFoiEnviado = reciboWhatsapp.status === 400 || reciboWhatsapp.status === 404
        if (nadaFoiEnviado) {
          await sql`
            UPDATE lancamentos_financeiros
            SET recibo_enviado_em = NULL
            WHERE id = ${id} AND recibo_enviado_em = ${agoraIso}
          `.catch(() => {})
        } else {
          reciboEnviadoEm = agoraIso
        }
        console.error("[lancamentos] recibo automático não enviado:", id, reciboWhatsapp.erro)
      }
    }
  }

  // Flags de controle não voltam no corpo da resposta.
  const { suprimirReciboAutomatico, reabrirPagamento, ...lancamentoLimpo } = b
  void suprimirReciboAutomatico
  void reabrirPagamento
  const resposta = {
    ...lancamentoLimpo,
    // Sempre o que está no banco: se a baixa foi preservada, a tela corrige o
    // "pendente" que ela mostraria por conta própria.
    status: statusGravado,
    pagoEm: pagoEmGravado,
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
