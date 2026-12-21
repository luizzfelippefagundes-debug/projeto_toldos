"use client"

import { useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { useData } from "@/context/data-context"
import { Button } from "@/components/ui/button"
import { calcularOrcamentoSalvo } from "@/lib/orcamento-itens"
import { ehImagem, formatarNumeroOrcamento, gerarLinhasOrcamento } from "@/lib/orcamento-pdf"
import { textoCondicoesPagamento } from "@/lib/parcelas"
import { OrcamentoOficial } from "@/components/orcamentos/orcamento-oficial"
import { ArrowLeft, MessageCircle, Printer, FileCheck } from "lucide-react"
import { SimuladorMercadoPagoDialog } from "@/components/orcamentos/simulador-mercadopago-dialog"
import { CobrancaCartaoDialog } from "@/components/orcamentos/cobranca-cartao-dialog"
import { formatarData, formatarMoeda } from "@/lib/format"
import { linkWhatsapp, mensagemOrcamentoWhatsapp, telefoneParaWhatsapp } from "@/lib/whatsapp"
import { gerarPdfOrcamento } from "@/lib/pdf-orcamento"

function arquivoParaBase64(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : ""
      resolve(res.replace(/^data:[^;]+;base64,/, ""))
    }
    reader.onerror = () => reject(reader.error ?? new Error("Falha ao ler PDF"))
    reader.readAsDataURL(arquivo)
  })
}

export default function OrcamentoOficialPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { orcamentos, clientes, materiais, servicos, acabamentos } = useData()
  const [enviando, setEnviando] = useState(false)

  const orcamento = orcamentos.find((o) => o.id === id)

  if (!orcamento) {
    return (
      <div className="flex flex-col gap-4 p-8">
        <p className="text-sm text-muted-foreground">Orçamento não encontrado.</p>
        <Button variant="outline" className="self-start" onClick={() => router.push("/orcamentos")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar ao histórico
        </Button>
      </div>
    )
  }

  const cliente = clientes.find((c) => c.id === orcamento.clienteId)
  const material = materiais.find((m) => m.id === orcamento.item.materialId)

  const resultado = calcularOrcamentoSalvo(orcamento, materiais, servicos)

  const total = orcamento.totalFechado ?? resultado?.total ?? 0
  const nomeMaterial = orcamento.materialFechado?.nome ?? material?.nome ?? "Material removido"
  const unidadeMaterial = orcamento.materialFechado?.unidade ?? material?.unidade ?? "unidade"

  const linhas = resultado
    ? gerarLinhasOrcamento({
        item: orcamento.item,
        nomeMaterial,
        unidadeMaterial,
        acabamentosDisponiveis: acabamentos,
        resultado,
        total,
        adicionais: (orcamento.item.itensAdicionais ?? []).map((extra) => {
          const materialExtra = materiais.find((m) => m.id === extra.materialId)
          return {
            item: extra,
            nomeMaterial: extra.materialFechado?.nome ?? materialExtra?.nome ?? "Material removido",
            unidadeMaterial: extra.materialFechado?.unidade ?? materialExtra?.unidade ?? ("unidade" as const),
          }
        }),
      })
    : []

  const fotos = [
    ...(orcamento.anexoUrl && ehImagem(orcamento.anexoNome)
      ? [{ url: orcamento.anexoUrl, legenda: "" }]
      : []),
    ...(orcamento.item.fotos ?? []),
  ]
  const condicoes = orcamento.item.condicoesPagamento?.trim() || textoCondicoesPagamento(orcamento.item.entradaPercent)
  const numero = formatarNumeroOrcamento(orcamento.numero, orcamento.criadoEm)

  const validoAte = new Date(orcamento.criadoEm)
  validoAte.setDate(validoAte.getDate() + (orcamento.validadeDias ?? 7))
  const mensagemWhatsapp = mensagemOrcamentoWhatsapp({
    clienteNome: cliente?.nome ?? "cliente",
    numero,
    total: formatarMoeda(total).replace(/\u00a0/g, " "),
    validoAte: formatarData(validoAte.toISOString()),
  })
  const telefoneDestino = telefoneParaWhatsapp(cliente?.telefone ?? "")
  const linkDoWhatsapp = linkWhatsapp(cliente?.telefone ?? "", mensagemWhatsapp)

  async function handleEnviarWhatsapp() {
    if (!telefoneDestino || !orcamento) return
    setEnviando(true)
    try {
      const nomeArquivo = `Orcamento-${numero}.pdf`
      let pdfBase64: string | undefined

      try {
        const arquivo = await gerarPdfOrcamento("orcamento-print", nomeArquivo)
        // Mantém abaixo do limite de payload da API; se passar, o servidor gera o PDF.
        if (arquivo.size <= 3 * 1024 * 1024) {
          pdfBase64 = await arquivoParaBase64(arquivo)
        }
      } catch {
        // Fallback: o servidor gera o PDF caso a captura na tela falhe.
      }

      const res = await fetch("/api/whatsapp/enviar-orcamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orcamentoId: orcamento.id,
          telefone: telefoneDestino,
          mensagem: mensagemWhatsapp,
          pdfBase64,
          nomeArquivo,
          clienteNome: cliente?.nome ?? "Cliente",
          clienteId: cliente?.id ?? null,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.erro || "Falha ao enviar orçamento pelo WhatsApp.")
      }

      toast.success(
        `Orçamento em PDF enviado direto no WhatsApp para ${cliente?.nome ?? "o cliente"}!`
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao enviar pelo robô do WhatsApp."
      toast.error(msg, {
        action: linkDoWhatsapp
          ? {
              label: "Abrir WhatsApp",
              onClick: () => window.open(linkDoWhatsapp, "_blank"),
            }
          : undefined,
      })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="ghost" onClick={() => router.push("/orcamentos")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Button>
        <div className="flex flex-wrap gap-2">
          {telefoneDestino ? (
            <Button variant="outline" onClick={handleEnviarWhatsapp} disabled={enviando}>
              <MessageCircle className="mr-2 h-4 w-4" />
              {enviando ? "Enviando pelo WhatsApp..." : "Enviar pelo WhatsApp"}
            </Button>
          ) : (
            <Button variant="outline" disabled title="O cliente não tem telefone cadastrado">
              <MessageCircle className="mr-2 h-4 w-4" />
              Cliente sem telefone
            </Button>
          )}
          <SimuladorMercadoPagoDialog
            valorInicial={orcamento.totalFechado || resultado?.total || 0}
            nomeCliente={cliente?.nome}
          />
          <CobrancaCartaoDialog
            orcamentoId={orcamento.id}
            numeroOrcamento={orcamento.numero}
            valorTotal={orcamento.totalFechado || resultado?.total || 0}
            nomeCliente={cliente?.nome}
            telefoneCliente={cliente?.telefone}
            linkInicial={(orcamento as any).link_pagamento}
          />
          <Button
            variant="outline"
            onClick={() => router.push(`/orcamentos/${orcamento.id}/contrato`)}
          >
            <FileCheck className="mr-2 h-4 w-4" />
            Ver Contrato
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Imprimir / salvar PDF
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <OrcamentoOficial
          clienteNome={cliente?.nome ?? "—"}
          data={orcamento.criadoEm}
          numero={numero}
          linhas={linhas}
          total={total}
          condicoes={condicoes}
          entradaPercent={orcamento.item.entradaPercent}
          exibirOpcoesParcelas={true}
          validoAte={validoAte.toISOString()}
          fotos={fotos}
        />
      </div>
    </>
  )
}
