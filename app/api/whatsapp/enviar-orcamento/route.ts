import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { enviarDocumentoWhatsapp } from "@/lib/evolution-api"
import { gerarPdfOrcamentoServidor } from "@/lib/pdf-orcamento-servidor"
import { formatarNumeroOrcamento } from "@/lib/orcamento-pdf"
import { registrarMensagemBot } from "@/lib/bot-registro"
import type { Orcamento } from "@/lib/types"

export async function POST(req: Request) {
  try {
    const {
      orcamentoId,
      telefone,
      mensagem,
      pdfBase64: pdfBase64Recebido,
      nomeArquivo: nomeArquivoRecebido,
      clienteNome: clienteNomeRecebido,
      clienteId: clienteIdRecebido,
    } = await req.json()
    if (!orcamentoId) {
      return NextResponse.json({ erro: "orcamentoId obrigatório" }, { status: 400 })
    }

    const pdfBase64Limpo =
      typeof pdfBase64Recebido === "string"
        ? pdfBase64Recebido.replace(/^data:[^;]+;base64,/, "").trim()
        : ""

    const sql = getSql()
    const rows = await sql`SELECT * FROM orcamentos WHERE id = ${orcamentoId} LIMIT 1`
    const r = rows[0]

    if (!r && !pdfBase64Limpo) {
      return NextResponse.json({ erro: "Orçamento não encontrado" }, { status: 404 })
    }

    const clienteIdFinal = (r?.cliente_id as string | null) ?? clienteIdRecebido ?? null
    const clienteRows = clienteIdFinal
      ? await sql`SELECT nome, telefone FROM clientes WHERE id = ${clienteIdFinal} LIMIT 1`
      : []

    const clienteNome =
      (clienteRows[0]?.nome as string) || clienteNomeRecebido || "Cliente"
    const destinoTelefone = telefone || (clienteRows[0]?.telefone as string)

    if (!destinoTelefone) {
      return NextResponse.json({ erro: "Telefone do destinatário não informado" }, { status: 400 })
    }

    let nomeArquivo =
      typeof nomeArquivoRecebido === "string" && nomeArquivoRecebido.trim()
        ? nomeArquivoRecebido.trim()
        : "Orcamento.pdf"
    let numeroFormatado = ""
    let base64Final = pdfBase64Limpo

    if (r) {
      const orcamento: Orcamento = {
        id: r.id,
        numero: r.numero,
        clienteId: r.cliente_id,
        item: r.item,
        materialFechado: r.material_fechado,
        servicoFechado: r.servico_fechado,
        totalFechado: r.total_fechado ? Number(r.total_fechado) : undefined,
        ajusteManual: Number(r.ajuste_manual ?? 0),
        anexoNome: r.anexo_nome,
        status: r.status,
        criadoEm: r.criado_em,
        fechadoEm: r.fechado_em,
        validadeDias: r.validade_dias ?? undefined,
      }
      numeroFormatado = formatarNumeroOrcamento(orcamento.numero, orcamento.criadoEm)
      if (!nomeArquivoRecebido) {
        nomeArquivo = `Orcamento-${numeroFormatado}.pdf`
      }
      if (!base64Final) {
        const pdfBuffer = await gerarPdfOrcamentoServidor(orcamento, clienteNome)
        base64Final = pdfBuffer.toString("base64")
      }
    }

    const legenda =
      mensagem ||
      `📄 Segue em anexo o seu Orçamento${numeroFormatado ? ` nº ${numeroFormatado}` : ""} da Toldos Print!\n\nQualquer dúvida estamos à disposição.`

    const envio = await enviarDocumentoWhatsapp(
      destinoTelefone,
      base64Final,
      nomeArquivo,
      legenda
    )

    if (!envio.ok) {
      throw new Error(envio.erro || "Falha ao enviar documento PDF do orçamento pelo WhatsApp")
    }

    await registrarMensagemBot({
      clienteId: clienteIdFinal,
      clienteNome,
      telefone: destinoTelefone,
      texto: `📄 Orçamento em PDF enviado ao cliente: ${nomeArquivo}`,
      origem: "automatica",
      autor: "bot",
    })

    return NextResponse.json({
      ok: true,
      enviadoPara: destinoTelefone,
      cliente: clienteNome,
      nomeArquivo,
    })
  } catch (err: unknown) {
    console.error("[enviar-orcamento] erro:", err)
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ erro: msg }, { status: 500 })
  }
}
