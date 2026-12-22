"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useData } from "@/context/data-context"
import { useModoOffline } from "@/context/modo-offline-context"
import { armazenamentoLocal } from "@/lib/offline/armazenamento"
import { enfileirar, type ArquivoFila } from "@/lib/offline/fila"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { ClienteQuickAddDialog } from "@/components/orcamento/cliente-quick-add-dialog"
import { Combobox } from "@/components/ui/combobox"
import { Stepper, type StepperStep } from "@/components/orcamento/stepper"
import { calcularOrcamentoCompleto, quantidadeMaterialConsumida } from "@/lib/calculo"
import { formatarData, formatarMoeda } from "@/lib/format"
import { equipamentosAcessoSeed } from "@/lib/seed-data"
import {
  isFiniteNumberInput,
  isNonNegativeNumberInput,
  isPositiveNumberInput,
} from "@/lib/number"
import { toast } from "sonner"
import { Upload, FileCheck2, Printer, ArrowLeft, ArrowRight, Plus, X, Sparkles, Trash2, ExternalLink } from "lucide-react"
import type { FotoOrcamento } from "@/lib/types"
import { entradaEfetiva, textoCondicoesPagamento } from "@/lib/parcelas"
import { OrcamentoOficial } from "@/components/orcamentos/orcamento-oficial"
import { ItemAdicionalCard } from "@/components/orcamento/item-adicional-card"
import {
  formParaItem,
  formVazio,
  itemParaForm,
  pendenciasItem,
  type ItemAdicionalForm,
} from "@/lib/item-adicional-form"
import { ehImagem, formatarNumeroOrcamento, gerarLinhasOrcamento } from "@/lib/orcamento-pdf"
import { SimuladorMercadoPagoDialog } from "@/components/orcamentos/simulador-mercadopago-dialog"
import { comprimirImagemParaUpload } from "@/lib/comprimir-imagem"

// Id que o orçamento feito sem internet terá no servidor (mesmo formato do data-context).
function gerarIdOrcamentoOffline() {
  return `orc-${Math.random().toString(36).slice(2, 10)}`
}

function numeroOuZero(valor: string): number {
  const numero = Number(valor)
  return Number.isFinite(numero) ? numero : 0
}

const passos: StepperStep[] = [
  { numero: 1, titulo: "Cliente" },
  { numero: 2, titulo: "Produto" },
  { numero: 3, titulo: "Acabamentos" },
  { numero: 4, titulo: "Instalação" },
  { numero: 5, titulo: "Preço" },
  { numero: 6, titulo: "Finalizar" },
]

export function NovoOrcamentoForm() {
  const {
    clientes,
    materiais,
    servicos,
    orcamentos,
    rascunho,
    consumirRascunho,
    fecharOrcamento,
    updateOrcamento,
    acabamentos: acabamentosDisponiveis,
  } = useData()
  const router = useRouter()
  const offline = useModoOffline()
  // Arquivos das fotos adicionadas sem internet (a chave é a url temporária de prévia).
  const arquivosDasFotos = useRef(new Map<string, File>())
  const [salvoOffline, setSalvoOffline] = useState<{ clienteNome: string; total: number } | null>(null)
  const searchParams = useSearchParams()
  const editarId = searchParams.get("editar")
  const paramClienteId = searchParams.get("clienteId")
  const paramOrigem = searchParams.get("origem")
  const paramNome = searchParams.get("nome")
  const paramTelefone = searchParams.get("telefone")
  const orcamentoEditando = editarId
    ? orcamentos.find((o) => o.id === editarId && o.status !== "cancelado")
    : null
  const modoEdicao = Boolean(orcamentoEditando)

  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(typeof window !== "undefined" && window.innerWidth < 768)
    }
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  // Preenche clienteId vindo por URL (ex: a partir da Central do Bot)
  useEffect(() => {
    if (paramClienteId && !editarId && !rascunho) {
      setClienteId(paramClienteId)
    }
  }, [paramClienteId, editarId, rascunho])

  const [passoAtual, setPassoAtual] = useState(1)

  const [clienteId, setClienteId] = useState("")
  const [materialId, setMaterialId] = useState("")
  const [servicoId, setServicoId] = useState("")
  const [largura, setLargura] = useState("")
  const [altura, setAltura] = useState("")
  const [quantidadeUnidades, setQuantidadeUnidades] = useState("1")
  const [horasEstimadas, setHorasEstimadas] = useState("")
  const [observacaoItem, setObservacaoItem] = useState("")
  const [ajusteManualItem, setAjusteManualItem] = useState("0")
  // Itens a mais do orçamento (além do principal, que usa os campos acima).
  const [extras, setExtras] = useState<ItemAdicionalForm[]>([])
  const [ajusteManual, setAjusteManual] = useState("0")
  const [arquivo, setArquivo] = useState<File | null>(null)
  // Entrada cobrada ao fechar; o restante fica pra entrega. Vazio ou 0 = à vista.
  const [entradaPercent, setEntradaPercent] = useState("50")
  // Vazio = o texto das condições segue a entrada automaticamente.
  const [condicoesPagamento, setCondicoesPagamento] = useState("")
  const [fotos, setFotos] = useState<FotoOrcamento[]>([])
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const [acabamentosAtivos, setAcabamentosAtivos] = useState<
    Record<string, boolean>
  >({})
  const [acabamentosQtd, setAcabamentosQtd] = useState<Record<string, string>>(
    {}
  )
  // "qtd" = quantidade × preço unitário  |  "valor" = valor total direto em R$
  const [acabamentosModo, setAcabamentosModo] = useState<Record<string, "qtd" | "valor">>({})
  const [acabamentosValorDireto, setAcabamentosValorDireto] = useState<Record<string, string>>({})

  const [instalacaoIncluida, setInstalacaoIncluida] = useState(false)
  const [horasInstalacao, setHorasInstalacao] = useState("")
  const [custoHoraInstalacao, setCustoHoraInstalacao] = useState("")
  const [numAjudantes, setNumAjudantes] = useState("0")
  const [diariaAjudante, setDiariaAjudante] = useState("")
  const [equipamentoId, setEquipamentoId] = useState(equipamentosAcessoSeed[0].id)

  const [deslocamentoIncluido, setDeslocamentoIncluido] = useState(false)
  const [distanciaKm, setDistanciaKm] = useState("")
  const [custoPorKm, setCustoPorKm] = useState("")
  const [pedagio, setPedagio] = useState("")
  const [alimentacao, setAlimentacao] = useState("")

  const [margemPercent, setMargemPercent] = useState("0")
  const [acrescimoPercent, setAcrescimoPercent] = useState("0")
  const [descontoPercent, setDescontoPercent] = useState("0")
  const [impostoPercent, setImpostoPercent] = useState("6")
  const [validadeDias, setValidadeDias] = useState("7")
  const [entradaDinheiro, setEntradaDinheiro] = useState("")
  const [comissaoColaborador, setComissaoColaborador] = useState("0")

  // Chave para persistência automática de rascunho em localStorage
  const chaveArmazenamento = editarId
    ? `toldosprint_rascunho_edicao_${editarId}`
    : "toldosprint_rascunho_orcamento_v2"
  const carregamentoInicialConcluido = useRef(false)
  const [rascunhoRecuperadoInfo, setRascunhoRecuperadoInfo] = useState<{ salvoEm: number; clienteId?: string } | null>(null)
  const [ultimoSalvo, setUltimoSalvo] = useState<Date | null>(null)

  // "Válido até" depende de "hoje" (new Date()) — mesmo cuidado do Dashboard
  // e da Produção: calcular isso direto no render travaria a data numa
  // pré-renderização estática. Começa nulo e só calcula depois de montar.
  const [agora, setAgora] = useState<Date | null>(null)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgora(new Date())
  }, [])
  const validadeTimestamp = agora
    ? agora.getTime() + Number(validadeDias) * 24 * 60 * 60 * 1000
    : Number.NaN
  const validoAte = Number.isFinite(validadeTimestamp)
    ? new Date(validadeTimestamp)
    : null

  // Carrega orçamento em edição nos campos do formulário
  useEffect(() => {
    if (!orcamentoEditando) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClienteId(orcamentoEditando.clienteId)
    setMaterialId(orcamentoEditando.item.materialId)
    setServicoId(orcamentoEditando.item.servicoId)
    setLargura(orcamentoEditando.item.largura ? String(orcamentoEditando.item.largura) : "")
    setAltura(orcamentoEditando.item.altura ? String(orcamentoEditando.item.altura) : "")
    setQuantidadeUnidades(String(orcamentoEditando.item.quantidadeUnidades || 1))
    setHorasEstimadas(orcamentoEditando.item.horasEstimadas ? String(orcamentoEditando.item.horasEstimadas) : "")
    setObservacaoItem(orcamentoEditando.item.observacao ?? "")
    setAjusteManualItem(String(orcamentoEditando.item.ajusteManual ?? 0))
    setAjusteManual(String(orcamentoEditando.ajusteManual))
    setValidadeDias(String(orcamentoEditando.validadeDias ?? 7))
    const acabamentos = orcamentoEditando.item.acabamentos ?? []
    setAcabamentosAtivos(Object.fromEntries(acabamentos.map(({ acabamentoId }) => [acabamentoId, true])))
    setAcabamentosQtd(Object.fromEntries(acabamentos.map(({ acabamentoId, quantidade }) => [acabamentoId, String(quantidade)])))
    setAcabamentosModo(Object.fromEntries(acabamentos.map(({ acabamentoId, valorDireto }) => [acabamentoId, valorDireto != null ? "valor" : "qtd"])))
    setAcabamentosValorDireto(Object.fromEntries(acabamentos.filter(a => a.valorDireto != null).map(({ acabamentoId, valorDireto }) => [acabamentoId, String(valorDireto)])))
    const instalacao = orcamentoEditando.item.instalacao
    setInstalacaoIncluida(instalacao?.incluida ?? false)
    setHorasInstalacao(instalacao ? String(instalacao.horas) : "")
    setCustoHoraInstalacao(instalacao ? String(instalacao.custoHora) : "")
    setNumAjudantes(instalacao ? String(instalacao.numAjudantes) : "0")
    setDiariaAjudante(instalacao ? String(instalacao.diariaAjudante) : "")
    setEquipamentoId(instalacao?.equipamentoId ?? equipamentosAcessoSeed[0].id)
    const deslocamento = orcamentoEditando.item.deslocamento
    setDeslocamentoIncluido(deslocamento?.incluido ?? false)
    setDistanciaKm(deslocamento ? String(deslocamento.distanciaKm) : "")
    setCustoPorKm(deslocamento ? String(deslocamento.custoPorKm) : "")
    setPedagio(deslocamento ? String(deslocamento.pedagio) : "")
    setAlimentacao(deslocamento ? String(deslocamento.alimentacao) : "")
    setMargemPercent(String(orcamentoEditando.item.margemPercent ?? 0))
    setAcrescimoPercent(String(orcamentoEditando.item.acrescimoPercent ?? 0))
    setDescontoPercent(String(orcamentoEditando.item.descontoPercent ?? 0))
    setImpostoPercent(String(orcamentoEditando.item.impostoPercent ?? 0))
    setCondicoesPagamento(orcamentoEditando.item.condicoesPagamento ?? "")
    setEntradaPercent(String(orcamentoEditando.item.entradaPercent ?? 100))
    setComissaoColaborador(String(orcamentoEditando.item.comissaoPercent ?? 0))
    setFotos(orcamentoEditando.item.fotos ?? [])
    setExtras((orcamentoEditando.item.itensAdicionais ?? []).map(itemParaForm))
  // Os orçamentos chegam do servidor depois da página montar; roda de novo
  // quando o orçamento aparece, mas não a cada mudança na lista.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editarId, orcamentoEditando?.id])

  // `rascunho` vem da tela de Histórico (Duplicar) e só existe uma vez, no
  // momento em que esta página monta — mesmo caso já aceito para o
  // localStorage (context/data-context.tsx) e o relógio (dashboard/page.tsx).
  useEffect(() => {
    if (!rascunho) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClienteId(rascunho.clienteId)
    setMaterialId(rascunho.item.materialId)
    setServicoId(rascunho.item.servicoId)
    setLargura(rascunho.item.largura ? String(rascunho.item.largura) : "")
    setAltura(rascunho.item.altura ? String(rascunho.item.altura) : "")
    setQuantidadeUnidades(String(rascunho.item.quantidadeUnidades || 1))
    setHorasEstimadas(
      rascunho.item.horasEstimadas ? String(rascunho.item.horasEstimadas) : ""
    )
    setObservacaoItem(rascunho.item.observacao ?? "")
    setAjusteManualItem(String(rascunho.item.ajusteManual ?? 0))
    setAjusteManual(String(rascunho.ajusteManual))
    const acabamentos = rascunho.item.acabamentos ?? []
    setAcabamentosAtivos(
      Object.fromEntries(acabamentos.map(({ acabamentoId }) => [acabamentoId, true]))
    )
    setAcabamentosQtd(
      Object.fromEntries(
        acabamentos.map(({ acabamentoId, quantidade }) => [
          acabamentoId,
          String(quantidade),
        ])
      )
    )
    setAcabamentosModo(Object.fromEntries(acabamentos.map(({ acabamentoId, valorDireto }) => [acabamentoId, valorDireto != null ? "valor" : "qtd"])))
    setAcabamentosValorDireto(Object.fromEntries(acabamentos.filter(a => a.valorDireto != null).map(({ acabamentoId, valorDireto }) => [acabamentoId, String(valorDireto)])))

    const instalacao = rascunho.item.instalacao
    setInstalacaoIncluida(instalacao?.incluida ?? false)
    setHorasInstalacao(instalacao ? String(instalacao.horas) : "")
    setCustoHoraInstalacao(instalacao ? String(instalacao.custoHora) : "")
    setNumAjudantes(instalacao ? String(instalacao.numAjudantes) : "0")
    setDiariaAjudante(instalacao ? String(instalacao.diariaAjudante) : "")
    setEquipamentoId(instalacao?.equipamentoId ?? equipamentosAcessoSeed[0].id)

    const deslocamento = rascunho.item.deslocamento
    setDeslocamentoIncluido(deslocamento?.incluido ?? false)
    setDistanciaKm(deslocamento ? String(deslocamento.distanciaKm) : "")
    setCustoPorKm(deslocamento ? String(deslocamento.custoPorKm) : "")
    setPedagio(deslocamento ? String(deslocamento.pedagio) : "")
    setAlimentacao(deslocamento ? String(deslocamento.alimentacao) : "")
    setMargemPercent(String(rascunho.item.margemPercent ?? 0))
    setAcrescimoPercent(String(rascunho.item.acrescimoPercent ?? 0))
    setDescontoPercent(String(rascunho.item.descontoPercent ?? 0))
    setImpostoPercent(String(rascunho.item.impostoPercent ?? 0))
    setCondicoesPagamento(rascunho.item.condicoesPagamento ?? "")
    setEntradaPercent(String(rascunho.item.entradaPercent ?? 100))
    setFotos(rascunho.item.fotos ?? [])
    setExtras((rascunho.item.itensAdicionais ?? []).map(itemParaForm))
    consumirRascunho()
  }, [rascunho, consumirRascunho])

  // Recupera rascunho salvo do localStorage ao montar
  useEffect(() => {
    // Se for duplicação vinda do histórico (data-context rascunho), não sobrescreve
    if (rascunho) {
      carregamentoInicialConcluido.current = true
      return
    }

    try {
      const salvo = typeof window !== "undefined" ? localStorage.getItem(chaveArmazenamento) : null
      if (salvo) {
        const dados = JSON.parse(salvo)
        const temDados = Boolean(
          dados.clienteId ||
          dados.materialId ||
          dados.servicoId ||
          dados.largura ||
          dados.altura ||
          (dados.extras && dados.extras.length > 0) ||
          dados.observacaoItem ||
          (dados.ajusteManualItem && dados.ajusteManualItem !== "0") ||
          (dados.ajusteManual && dados.ajusteManual !== "0") ||
          (dados.acabamentosAtivos && Object.values(dados.acabamentosAtivos).some(Boolean))
        )

        if (temDados && (!modoEdicao || orcamentoEditando)) {
          if (dados.passoAtual && !editarId) setPassoAtual(Number(dados.passoAtual))
          if (dados.clienteId) setClienteId(dados.clienteId)
          if (dados.materialId) setMaterialId(dados.materialId)
          if (dados.servicoId) setServicoId(dados.servicoId)
          if (dados.largura) setLargura(dados.largura)
          if (dados.altura) setAltura(dados.altura)
          if (dados.quantidadeUnidades) setQuantidadeUnidades(dados.quantidadeUnidades)
          if (dados.horasEstimadas) setHorasEstimadas(dados.horasEstimadas)
          if (dados.observacaoItem) setObservacaoItem(dados.observacaoItem)
          if (dados.ajusteManualItem) setAjusteManualItem(dados.ajusteManualItem)
          if (dados.extras) setExtras(dados.extras)
          if (dados.ajusteManual) setAjusteManual(dados.ajusteManual)
          if (dados.entradaPercent) setEntradaPercent(dados.entradaPercent)
          if (dados.condicoesPagamento) setCondicoesPagamento(dados.condicoesPagamento)
          if (dados.fotos) setFotos(dados.fotos)
          if (dados.acabamentosAtivos) setAcabamentosAtivos(dados.acabamentosAtivos)
          if (dados.acabamentosQtd) setAcabamentosQtd(dados.acabamentosQtd)
          if (dados.acabamentosModo) setAcabamentosModo(dados.acabamentosModo)
          if (dados.acabamentosValorDireto) setAcabamentosValorDireto(dados.acabamentosValorDireto)
          if (dados.instalacaoIncluida != null) setInstalacaoIncluida(dados.instalacaoIncluida)
          if (dados.horasInstalacao) setHorasInstalacao(dados.horasInstalacao)
          if (dados.custoHoraInstalacao) setCustoHoraInstalacao(dados.custoHoraInstalacao)
          if (dados.numAjudantes) setNumAjudantes(dados.numAjudantes)
          if (dados.diariaAjudante) setDiariaAjudante(dados.diariaAjudante)
          if (dados.equipamentoId) setEquipamentoId(dados.equipamentoId)
          if (dados.deslocamentoIncluido != null) setDeslocamentoIncluido(dados.deslocamentoIncluido)
          if (dados.distanciaKm) setDistanciaKm(dados.distanciaKm)
          if (dados.custoPorKm) setCustoPorKm(dados.custoPorKm)
          if (dados.pedagio) setPedagio(dados.pedagio)
          if (dados.alimentacao) setAlimentacao(dados.alimentacao)
          if (dados.margemPercent) setMargemPercent(dados.margemPercent)
          if (dados.acrescimoPercent) setAcrescimoPercent(dados.acrescimoPercent)
          if (dados.descontoPercent) setDescontoPercent(dados.descontoPercent)
          if (dados.impostoPercent) setImpostoPercent(dados.impostoPercent)
          if (dados.validadeDias) setValidadeDias(dados.validadeDias)
          if (dados.comissaoColaborador) setComissaoColaborador(dados.comissaoColaborador)

          setRascunhoRecuperadoInfo({
            salvoEm: dados.salvoEm || Date.now(),
            clienteId: dados.clienteId,
          })
          setUltimoSalvo(new Date(dados.salvoEm || Date.now()))
        }
      }
    } catch (err) {
      console.warn("Falha ao recuperar rascunho local:", err)
    } finally {
      carregamentoInicialConcluido.current = true
    }
  }, [chaveArmazenamento, rascunho, editarId, modoEdicao, orcamentoEditando])

  // Salva automaticamente no localStorage a cada alteração
  useEffect(() => {
    if (!carregamentoInicialConcluido.current) return
    if (salvoOffline) return

    const temDados = Boolean(
      clienteId ||
      materialId ||
      servicoId ||
      largura ||
      altura ||
      extras.length > 0 ||
      observacaoItem ||
      (ajusteManualItem && ajusteManualItem !== "0") ||
      (ajusteManual && ajusteManual !== "0") ||
      Object.values(acabamentosAtivos).some(Boolean)
    )

    if (!temDados) {
      return
    }

    const timer = setTimeout(() => {
      try {
        const dadosParaSalvar = {
          passoAtual,
          clienteId,
          materialId,
          servicoId,
          largura,
          altura,
          quantidadeUnidades,
          horasEstimadas,
          observacaoItem,
          ajusteManualItem,
          extras,
          ajusteManual,
          entradaPercent,
          condicoesPagamento,
          fotos,
          acabamentosAtivos,
          acabamentosQtd,
          acabamentosModo,
          acabamentosValorDireto,
          instalacaoIncluida,
          horasInstalacao,
          custoHoraInstalacao,
          numAjudantes,
          diariaAjudante,
          equipamentoId,
          deslocamentoIncluido,
          distanciaKm,
          custoPorKm,
          pedagio,
          alimentacao,
          margemPercent,
          acrescimoPercent,
          descontoPercent,
          impostoPercent,
          validadeDias,
          comissaoColaborador,
          salvoEm: Date.now(),
        }
        localStorage.setItem(chaveArmazenamento, JSON.stringify(dadosParaSalvar))
        setUltimoSalvo(new Date())
      } catch (e) {
        console.warn("Falha ao salvar rascunho:", e)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [
    chaveArmazenamento,
    salvoOffline,
    passoAtual,
    clienteId,
    materialId,
    servicoId,
    largura,
    altura,
    quantidadeUnidades,
    horasEstimadas,
    observacaoItem,
    ajusteManualItem,
    extras,
    ajusteManual,
    entradaPercent,
    condicoesPagamento,
    fotos,
    acabamentosAtivos,
    acabamentosQtd,
    acabamentosModo,
    acabamentosValorDireto,
    instalacaoIncluida,
    horasInstalacao,
    custoHoraInstalacao,
    numAjudantes,
    diariaAjudante,
    equipamentoId,
    deslocamentoIncluido,
    distanciaKm,
    custoPorKm,
    pedagio,
    alimentacao,
    margemPercent,
    acrescimoPercent,
    descontoPercent,
    impostoPercent,
    validadeDias,
    comissaoColaborador,
  ])

  // Evita fechar a aba por engano com dados preenchidos
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const temDados = Boolean(clienteId || materialId || largura || altura || extras.length > 0 || (ajusteManual && ajusteManual !== "0"))
      if (temDados && !salvoOffline) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [clienteId, materialId, largura, altura, extras.length, ajusteManual, salvoOffline])

  function descartarRascunho() {
    try {
      localStorage.removeItem(chaveArmazenamento)
    } catch {}
    setPassoAtual(1)
    setClienteId("")
    setMaterialId("")
    setServicoId("")
    setLargura("")
    setAltura("")
    setQuantidadeUnidades("1")
    setHorasEstimadas("")
    setObservacaoItem("")
    setExtras([])
    setAjusteManual("0")
    setEntradaPercent("50")
    setCondicoesPagamento("")
    setFotos([])
    setAcabamentosAtivos({})
    setAcabamentosQtd({})
    setAcabamentosModo({})
    setAcabamentosValorDireto({})
    setInstalacaoIncluida(false)
    setHorasInstalacao("")
    setCustoHoraInstalacao("")
    setNumAjudantes("0")
    setDiariaAjudante("")
    setDeslocamentoIncluido(false)
    setDistanciaKm("")
    setCustoPorKm("")
    setPedagio("")
    setAlimentacao("")
    setMargemPercent("0")
    setAcrescimoPercent("0")
    setDescontoPercent("0")
    setImpostoPercent("6")
    setValidadeDias("7")
    setComissaoColaborador("0")
    setRascunhoRecuperadoInfo(null)
    setUltimoSalvo(null)
    toast.info("Rascunho descartado. O formulário foi limpo.")
  }

  const material = materiais.find((m) => m.id === materialId)
  const servico = servicos.find((s) => s.id === servicoId)
  const cliente = clientes.find((c) => c.id === clienteId)

  const item = useMemo(
    () => ({
      materialId,
      servicoId,
      largura: numeroOuZero(largura),
      altura: numeroOuZero(altura),
      quantidadeUnidades: numeroOuZero(quantidadeUnidades),
      horasEstimadas: numeroOuZero(horasEstimadas),
      acabamentos: acabamentosDisponiveis
        .filter((a) => {
          if (!acabamentosAtivos[a.id]) return false
          const temValorDireto = isPositiveNumberInput(acabamentosValorDireto[a.id] ?? "")
          const temQtd = isPositiveNumberInput(acabamentosQtd[a.id] ?? "")
          return temValorDireto || temQtd
        })
        .map((a) => ({
          acabamentoId: a.id,
          quantidade: numeroOuZero(acabamentosQtd[a.id] ?? ""),
          ...(isPositiveNumberInput(acabamentosValorDireto[a.id] ?? "") ? { valorDireto: numeroOuZero(acabamentosValorDireto[a.id] ?? "") } : {}),
        })),
      instalacao: {
        incluida: instalacaoIncluida,
        horas: numeroOuZero(horasInstalacao),
        custoHora: numeroOuZero(custoHoraInstalacao),
        numAjudantes: numeroOuZero(numAjudantes),
        diariaAjudante: numeroOuZero(diariaAjudante),
        equipamentoId,
      },
      deslocamento: {
        incluido: deslocamentoIncluido,
        distanciaKm: numeroOuZero(distanciaKm),
        custoPorKm: numeroOuZero(custoPorKm),
        pedagio: numeroOuZero(pedagio),
        alimentacao: numeroOuZero(alimentacao),
      },
      margemPercent: numeroOuZero(margemPercent),
      acrescimoPercent: numeroOuZero(acrescimoPercent),
      descontoPercent: numeroOuZero(descontoPercent),
      impostoPercent: numeroOuZero(impostoPercent),
      condicoesPagamento: condicoesPagamento.trim() || undefined,
      entradaPercent: numeroOuZero(entradaPercent),
      comissaoPercent: numeroOuZero(comissaoColaborador) > 0 ? numeroOuZero(comissaoColaborador) : undefined,
      fotos: fotos.length > 0 ? fotos : undefined,
      observacao: observacaoItem.trim() || undefined,
      ajusteManual: numeroOuZero(ajusteManualItem) !== 0 ? numeroOuZero(ajusteManualItem) : undefined,
      itensAdicionais: extras.length > 0 ? extras.map(formParaItem) : undefined,
    }),
    [
      materialId,
      servicoId,
      largura,
      altura,
      quantidadeUnidades,
      horasEstimadas,
      observacaoItem,
      ajusteManualItem,
      acabamentosAtivos,
      acabamentosQtd,
      instalacaoIncluida,
      horasInstalacao,
      custoHoraInstalacao,
      numAjudantes,
      diariaAjudante,
      equipamentoId,
      deslocamentoIncluido,
      distanciaKm,
      custoPorKm,
      pedagio,
      alimentacao,
      margemPercent,
      acrescimoPercent,
      descontoPercent,
      impostoPercent,
      condicoesPagamento,
      entradaPercent,
      comissaoColaborador,
      fotos,
      extras,
    ]
  )

  const resultado = material
    ? calcularOrcamentoCompleto(
        item,
        material,
        servico ?? null,
        Number(ajusteManual) || 0,
        acabamentosDisponiveis,
        equipamentosAcessoSeed,
        { materiais, servicos }
      )
    : null

  const dimensoesValidas =
    isPositiveNumberInput(largura) && isPositiveNumberInput(altura)
  const quantidadeValida =
    isPositiveNumberInput(quantidadeUnidades) &&
    Number.isInteger(Number(quantidadeUnidades))
  const medidasValidas =
    Boolean(material) &&
    (material?.unidade !== "m2" || dimensoesValidas) &&
    quantidadeValida &&
    (servico?.formaCobranca !== "m2" || dimensoesValidas)

  const camposNaoNegativos = [
    horasEstimadas,
    margemPercent,
    acrescimoPercent,
    descontoPercent,
    impostoPercent,
    horasInstalacao,
    custoHoraInstalacao,
    numAjudantes,
    diariaAjudante,
    distanciaKm,
    custoPorKm,
    pedagio,
    alimentacao,
  ]
  const camposOpcionaisValidos = camposNaoNegativos.every(
    (valor) =>
      valor.trim() === "" || isNonNegativeNumberInput(valor)
  )
  const acabamentosValidos = acabamentosDisponiveis.every((acabamento) => {
    if (!acabamentosAtivos[acabamento.id]) return true
    return (
      isPositiveNumberInput(acabamentosValorDireto[acabamento.id] ?? "") ||
      isPositiveNumberInput(acabamentosQtd[acabamento.id] ?? "")
    )
  })
  const entradaValida =
    entradaPercent.trim() === "" ||
    (isNonNegativeNumberInput(entradaPercent) && Number(entradaPercent) <= 100)
  const validadeValida =
    isPositiveNumberInput(validadeDias) &&
    Number.isInteger(Number(validadeDias)) &&
    Number.isFinite(validadeTimestamp)
  const horasEstimadasValidas =
    servico?.formaCobranca !== "hora" ||
    isPositiveNumberInput(horasEstimadas)
  const acrescimoValido =
    Number(acrescimoPercent) >= 0
  const descontoValido =
    Number(descontoPercent) >= 0 && Number(descontoPercent) <= 100
  const pendenciasExtras = extras.flatMap((form, i) =>
    pendenciasItem(form, materiais, servicos, i + 2)
  )
  const extrasValidos = pendenciasExtras.length === 0
  const dadosValidos =
    Boolean(cliente) &&
    Boolean(material) &&
    medidasValidas &&
    camposOpcionaisValidos &&
    acabamentosValidos &&
    extrasValidos &&
    validadeValida &&
    entradaValida &&
    acrescimoValido &&
    descontoValido &&
    horasEstimadasValidas &&
    Number.isInteger(Number(numAjudantes)) &&
    isFiniteNumberInput(ajusteManualItem) &&
    isFiniteNumberInput(ajusteManual) &&
    Boolean(resultado) &&
    Number.isFinite(resultado?.total) &&
    (resultado?.total ?? -1) >= 0

  const temAnexoEtapa6 = Boolean(
    arquivo ||
    (orcamentoEditando?.anexoUrl && orcamentoEditando.anexoNome) ||
    fotos.length > 0
  )
  const pendenciaFotoCelular = isMobile && !temAnexoEtapa6 && "anexe a foto ou vídeo do local (obrigatório no celular)"

  // Lista do que falta — mostrada perto do botão "Fechar Orçamento" quando
  // ele estiver desabilitado, pra nunca ficar travado sem explicação.
  const pendencias = [
    !cliente && "selecione o cliente",
    !material && "selecione o material",
    material && !medidasValidas && "preencha as medidas corretamente",
    !isFiniteNumberInput(ajusteManualItem) && "Item 1: revise o ajuste manual",
    ...pendenciasExtras,
    !camposOpcionaisValidos && "revise os campos de instalação/deslocamento",
    !acabamentosValidos && "informe a quantidade dos acabamentos marcados",
    !validadeValida && "informe a validade do orçamento",
    !entradaValida && "a entrada deve ficar entre 0% e 100%",
    !acrescimoValido && "o acréscimo não pode ser negativo",
    !descontoValido && "o desconto deve ficar entre 0% e 100%",
    !horasEstimadasValidas && "informe as horas estimadas do serviço",
    !Number.isInteger(Number(numAjudantes)) && "revise o número de ajudantes",
    !isFiniteNumberInput(ajusteManual) && "revise o ajuste manual",
    pendenciaFotoCelular,
  ].filter((p): p is string => Boolean(p))
  const podeFechar = dadosValidos && (!isMobile || temAnexoEtapa6)

  // Pendências por etapa: no passo a passo o "Próximo" só libera quando a
  // etapa atual está certa, pra ninguém chegar no fim sem saber o que faltou.
  const pendenciasPorPasso: Record<number, (string | false | undefined)[]> = {
    1: [!cliente && "selecione o cliente"],
    2: [
      !material && "selecione o material",
      material && !medidasValidas && "preencha as medidas corretamente",
      !horasEstimadasValidas && "informe as horas estimadas do serviço",
      !isFiniteNumberInput(ajusteManualItem) && "Item 1: revise o ajuste manual",
      ...pendenciasExtras,
    ],
    3: [!acabamentosValidos && "informe a quantidade dos acabamentos marcados"],
    4: [
      !camposOpcionaisValidos && "revise os campos de instalação/deslocamento",
      !Number.isInteger(Number(numAjudantes)) && "revise o número de ajudantes",
    ],
    5: [
      !validadeValida && "informe a validade do orçamento",
      !entradaValida && "a entrada deve ficar entre 0% e 100%",
      !acrescimoValido && "o acréscimo não pode ser negativo",
      !descontoValido && "o desconto deve ficar entre 0% e 100%",
      !isFiniteNumberInput(ajusteManual) && "revise o ajuste manual",
    ],
    6: [pendenciaFotoCelular],
  }
  const pendenciasPassoAtual = (pendenciasPorPasso[passoAtual] ?? []).filter(
    (p): p is string => Boolean(p)
  )

  // Dados do PDF oficial. Orçamento novo ainda não tem número: usa o próximo
  // da sequência (mesma regra do data-context), que é o que ele vai receber.
  const dataPdf = orcamentoEditando?.criadoEm ?? new Date().toISOString()
  const numeroPdf = formatarNumeroOrcamento(
    orcamentoEditando?.numero ??
      orcamentos.reduce((max, o) => Math.max(max, o.numero), 1000) + 1,
    dataPdf
  )
  const [urlAnexoLocal, setUrlAnexoLocal] = useState<string | null>(null)
  useEffect(() => {
    if (!arquivo || !ehImagem(arquivo.type)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrlAnexoLocal(null)
      return
    }
    const url = URL.createObjectURL(arquivo)
    setUrlAnexoLocal(url)
    return () => URL.revokeObjectURL(url)
  }, [arquivo])
  const urlAnexoPdf =
    urlAnexoLocal ??
    (!arquivo && orcamentoEditando?.anexoUrl && ehImagem(orcamentoEditando.anexoNome)
      ? orcamentoEditando.anexoUrl
      : null)
  const fotosPdf = [...(urlAnexoPdf ? [{ url: urlAnexoPdf, legenda: "" }] : []), ...fotos]

  const linhasPdf =
    material && resultado
      ? gerarLinhasOrcamento({
          item,
          nomeMaterial: material.nome,
          unidadeMaterial: material.unidade,
          acabamentosDisponiveis,
          resultado,
          total: resultado.total,
          adicionais: extras.map((form) => {
            const materialExtra = materiais.find((m) => m.id === form.materialId)
            return {
              item: formParaItem(form),
              nomeMaterial: materialExtra?.nome ?? "Material removido",
              unidadeMaterial: materialExtra?.unidade ?? ("unidade" as const),
            }
          }),
        })
      : []

  function irPara(passo: number) {
    if (passo > passoAtual && pendenciasPassoAtual.length > 0) {
      toast.error(`Falta: ${pendenciasPassoAtual.join(", ")}`)
      return
    }
    setPassoAtual(Math.min(Math.max(passo, 1), passos.length))
  }

  function handleGerarPdf() {
    if (!dadosValidos) {
      toast.error("Revise os dados e valores do orçamento antes de gerar o PDF")
      return
    }
    window.print()
  }

  async function handleSalvarEdicao(fechar = false) {
    if (!podeFechar || !orcamentoEditando) return
    setEnviando(true)
    try {
      let novoAnexoUrl: string | undefined
      let novoAnexoNome: string | null = orcamentoEditando.anexoNome
      if (arquivo) {
        const arqProcessado = await comprimirImagemParaUpload(arquivo)
        const form = new FormData()
        form.append("file", arqProcessado)
        const res = await fetch("/api/upload", { method: "POST", body: form })
        if (!res.ok) {
          toast.error("Falha no upload do arquivo")
          return
        }
        const { url } = await res.json()
        novoAnexoUrl = url
        novoAnexoNome = arquivo.name
      }
      const salvou = updateOrcamento(orcamentoEditando.id, {
        clienteId: clienteId,
        item,
        ajusteManual: numeroOuZero(ajusteManual),
        validadeDias: numeroOuZero(validadeDias),
        anexoNome: novoAnexoNome,
        anexoUrl: novoAnexoUrl,
      }, { fechar })
      if (!salvou) {
        toast.error("Este orçamento já tem pagamento registrado no financeiro e não pode ser editado.")
        return
      }
      try {
        localStorage.removeItem(chaveArmazenamento)
      } catch {}
      toast.success(fechar ? "Orçamento fechado." : "Orçamento atualizado.")
      router.push("/orcamentos")
    } catch {
      toast.error("Erro ao salvar alterações.")
    } finally {
      setEnviando(false)
    }
  }

  function paraArquivoFila(arquivoLocal: File): ArquivoFila {
    return { nome: arquivoLocal.name, tipo: arquivoLocal.type, dados: arquivoLocal }
  }

  // Sem internet: guarda o orçamento na fila do aparelho (sobe quando o sinal voltar).
  async function handleEnfileirar() {
    if (!podeFechar || !cliente || !material) return
    setEnviando(true)
    try {
      const id = gerarIdOrcamentoOffline()
      const fotosComArquivo = fotos.filter((f) => arquivosDasFotos.current.has(f.url))
      await enfileirar(armazenamentoLocal(), {
        id,
        clienteId: cliente.id,
        clienteNovo: cliente.id.startsWith("cli-offline-") ? cliente : undefined,
        item: {
          ...item,
          fotos:
            fotosComArquivo.length > 0
              ? fotosComArquivo.map((f, i) => ({ url: `foto:${i}`, legenda: f.legenda }))
              : undefined,
        },
        ajusteManual: numeroOuZero(ajusteManual),
        validadeDias: numeroOuZero(validadeDias),
        anexo: arquivo ? paraArquivoFila(arquivo) : undefined,
        fotos: fotosComArquivo.map((f) => paraArquivoFila(arquivosDasFotos.current.get(f.url)!)),
        totalProvisorio: resultado?.total ?? 0,
        criadoEm: new Date().toISOString(),
      })
      setSalvoOffline({ clienteNome: cliente.nome, total: resultado?.total ?? 0 })
      try {
        localStorage.removeItem(chaveArmazenamento)
      } catch {}
    } catch {
      toast.error("Não foi possível salvar no aparelho. Tente de novo.")
    } finally {
      setEnviando(false)
    }
  }

  async function handleFechar() {
    if (offline) return handleEnfileirar()
    if (!podeFechar || !cliente || !material) return
    setEnviando(true)
    try {
      let anexoNome: string | null = null
      let anexoUrl: string | undefined
      if (arquivo) {
        const arqProcessado = await comprimirImagemParaUpload(arquivo)
        const form = new FormData()
        form.append("file", arqProcessado)
        const res = await fetch("/api/upload", { method: "POST", body: form })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          toast.error(err.error ?? "Falha no upload do arquivo")
          return
        }
        const { url } = await res.json()
        anexoNome = arquivo.name
        anexoUrl = url
      }
      const orcamento = fecharOrcamento({
        clienteId: cliente.id,
        item,
        ajusteManual: numeroOuZero(ajusteManual),
        anexoNome,
        anexoUrl,
        validadeDias: numeroOuZero(validadeDias),
        origem: paramOrigem || undefined,
      })

      // Envia email em background se o cliente tiver email cadastrado
      if (cliente.email && resultado) {
        fetch("/api/email-orcamento", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clienteNome: cliente.nome,
            clienteEmail: cliente.email,
            numero: orcamento.numero,
            material: material.nome,
            servico: servico?.nome,
            total: resultado.total + numeroOuZero(ajusteManual),
            validoAte: validoAte ? formatarData(validoAte.toISOString()) : undefined,
          }),
        })
          .then((r) => r.json())
          .then((j) => {
            if (!j.ok) toast.error("Orçamento fechado, mas falha ao enviar email.")
            else toast.success(`Email enviado para ${cliente.email}`)
          })
          .catch(() => toast.error("Orçamento fechado, mas falha ao enviar email."))
      }

      toast.success(`Orçamento fechado para ${cliente.nome}`)
      try {
        localStorage.removeItem(chaveArmazenamento)
      } catch {}
      router.push(`/orcamentos/${orcamento.id}/orcamento`)
    } catch {
      toast.error("Erro ao enviar arquivo. Tente novamente.")
    } finally {
      setEnviando(false)
    }
  }

  async function adicionarFotos(arquivos: FileList | null) {
    const imagens = Array.from(arquivos ?? []).filter((f) => f.type.startsWith("image/"))
    if (imagens.length === 0) return
    if (offline) {
      const novas: FotoOrcamento[] = imagens.map((imagem) => {
        const url = URL.createObjectURL(imagem)
        arquivosDasFotos.current.set(url, imagem)
        return { url, legenda: "" }
      })
      setFotos((atual) => [...atual, ...novas])
      return
    }
    setEnviandoFoto(true)
    try {
      const novas: FotoOrcamento[] = []
      for (const imagem of imagens) {
        const arqProcessado = await comprimirImagemParaUpload(imagem)
        const form = new FormData()
        form.append("file", arqProcessado)
        const res = await fetch("/api/upload", { method: "POST", body: form })
        if (!res.ok) {
          toast.error(`Falha ao enviar ${imagem.name}`)
          continue
        }
        const { url } = await res.json()
        novas.push({ url, legenda: "" })
      }
      setFotos((atual) => [...atual, ...novas])
    } finally {
      setEnviandoFoto(false)
    }
  }

  // Na edição a tela é uma página única: todos os blocos aparecem juntos,
  // sem etapas, pra alterar só o campo que precisa.
  function mostrarPasso(passo: number) {
    return modoEdicao || passoAtual === passo
  }

  function toggleAcabamento(id: string, ativo: boolean) {
    setAcabamentosAtivos((atual) => ({ ...atual, [id]: ativo }))
  }

  function setQtdAcabamento(id: string, valor: string) {
    setAcabamentosQtd((atual) => ({ ...atual, [id]: valor }))
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Depois de salvar offline, a confirmação aparece sozinha (sem título nem passos). */}
      {!salvoOffline && (
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold">
              {modoEdicao ? `Editar Orçamento #${orcamentoEditando?.numero}` : "Novo Orçamento"}
            </h1>
            {ultimoSalvo && !modoEdicao && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Rascunho salvo às {ultimoSalvo.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {modoEdicao
              ? "Altere o que precisar e salve. O total ao lado atualiza na hora."
              : "Preencha os passos abaixo — o valor é calculado automaticamente e salvo como rascunho contínuo."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/materiais"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-all shadow-2xs"
            title="Abre a consulta de materiais em uma nova aba sem fechar o orçamento atual"
          >
            <ExternalLink className="h-3.5 w-3.5 text-primary" />
            <span>Consultar Materiais ↗</span>
          </a>
          <a
            href="/estoque"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-all shadow-2xs"
            title="Abre a consulta de estoque em uma nova aba sem fechar o orçamento atual"
          >
            <ExternalLink className="h-3.5 w-3.5 text-amber-500" />
            <span>Consultar Estoque ↗</span>
          </a>

          {!modoEdicao && Boolean(clienteId || materialId || extras.length > 0 || (ajusteManual && ajusteManual !== "0")) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={descartarRascunho}
              className="h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              title="Limpar todos os campos e começar um orçamento do zero"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              Limpar Rascunho
            </Button>
          )}

          {modoEdicao && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Button variant="outline" onClick={() => router.push("/orcamentos")}>
                Cancelar
              </Button>
              <Button variant="outline" onClick={handleGerarPdf}>
                <Printer className="mr-2 h-4 w-4" />
                PDF
              </Button>
              <Button
                variant={orcamentoEditando?.status === "aberto" ? "outline" : "default"}
                disabled={!podeFechar || enviando}
                onClick={() => handleSalvarEdicao()}
              >
                {enviando ? "Salvando..." : "Salvar"}
              </Button>
              {orcamentoEditando?.status === "aberto" && (
                <Button disabled={!podeFechar || enviando} onClick={() => handleSalvarEdicao(true)}>
                  Salvar e fechar
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {rascunhoRecuperadoInfo && !salvoOffline && !modoEdicao && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 print:hidden animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-xs sm:text-sm font-semibold">
                Rascunho recuperado de onde você parou!
              </p>
              <p className="text-[11px] opacity-80">
                Seus itens, medidas manuais e dados foram restaurados automaticamente (salvo às {new Date(rascunhoRecuperadoInfo.salvoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRascunhoRecuperadoInfo(null)}
              className="h-7 text-xs font-semibold border-amber-500/30 bg-background/50 hover:bg-background"
            >
              Continuar editando
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={descartarRascunho}
              className="h-7 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Descartar rascunho
            </Button>
          </div>
        </div>
      )}

      {!modoEdicao && !salvoOffline && (
        <Card className="print:hidden">
          <CardContent className="pt-6">
            <Stepper passos={passos} atual={passoAtual} />
          </CardContent>
        </Card>
      )}

      <div className="hidden print:block">
        <OrcamentoOficial
          clienteNome={cliente?.nome ?? "—"}
          data={dataPdf}
          numero={offline ? "" : numeroPdf}
          linhas={linhasPdf}
          total={resultado?.total ?? 0}
          condicoes={condicoesPagamento.trim() || textoCondicoesPagamento(numeroOuZero(entradaPercent))}
          exibirOpcoesParcelas={true}
          entradaPercent={numeroOuZero(entradaPercent)}
          fotos={fotosPdf}
          provisorio={offline}
        />
      </div>

      {salvoOffline && (
        <Card className="print:hidden">
          <CardContent className="flex flex-col gap-4 pt-6">
            <p className="text-lg font-semibold">Orçamento salvo no aparelho</p>
            <p className="text-sm text-muted-foreground">
              Cliente: {salvoOffline.clienteNome} · Total {formatarMoeda(salvoOffline.total)}.
              Ele será enviado automaticamente quando houver internet. Enquanto isso,
              você pode gerar o PDF provisório (sem número) para mostrar ao cliente.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" />
                Gerar PDF provisório
              </Button>
              {/* Recarrega a tela offline inteira (guardada no aparelho) pra zerar o formulário. */}
              {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
              <Button onClick={() => window.location.assign("/offline")}>
                Fazer outro orçamento
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!salvoOffline && (
      <div className="grid gap-6 lg:grid-cols-3 print:hidden">
        <div
          className={cn(
            "flex flex-col gap-6 lg:col-span-2 print:hidden",
            // Edição: só os campos rolam; menu e resumo ficam parados.
            // Os blocos não podem encolher pra caber na altura, senão cortam.
            modoEdicao &&
              "lg:scroll-painel lg:h-[calc(100dvh-10rem)] lg:py-5 lg:pr-3 lg:[&>*]:shrink-0"
          )}
        >
          {mostrarPasso(1) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 1 de 6 — "}Cliente
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-end gap-4">
                <div className="flex flex-1 min-w-[280px] sm:min-w-[400px] flex-col gap-2">
                  <Label>Cliente</Label>
                  <Combobox
                    options={clientes.map((c) => ({ value: c.id, label: c.nome }))}
                    value={clienteId}
                    onValueChange={setClienteId}
                    placeholder="Selecione o cliente"
                    searchPlaceholder="Buscar cliente por nome..."
                    emptyText="Nenhum cliente encontrado."
                    className="w-full"
                  />
                </div>
                <ClienteQuickAddDialog
                  onCriado={(c) => setClienteId(c.id)}
                  origemPadrao={paramOrigem || undefined}
                  nomeInicial={paramNome || undefined}
                  telefoneInicial={paramTelefone || undefined}
                />
              </CardContent>
            </Card>
          )}

          {mostrarPasso(2) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 2 de 6 — "}Produto e medidas
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {extras.length > 0 && (
                  <p className="text-sm font-semibold">Item 1</p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <Label>Material</Label>
                      <a
                        href="/materiais"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-primary hover:underline flex items-center gap-1 font-medium"
                        title="Abre a lista completa de materiais e valores em uma nova aba para conferir sem sair deste orçamento"
                      >
                        Consultar tabela em nova aba ↗
                      </a>
                    </div>
                    <Combobox
                      options={materiais.map((m) => ({ value: m.id, label: m.nome }))}
                      value={materialId}
                      onValueChange={setMaterialId}
                      placeholder="Selecione o material"
                      searchPlaceholder="Buscar material..."
                      emptyText="Nenhum material encontrado."
                      className="w-full min-w-0"
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-2">
                    <Label>
                      Serviço{" "}
                      <span className="font-normal text-muted-foreground">(opcional)</span>
                    </Label>
                    <Select
                      value={servicoId}
                      onValueChange={(v) => setServicoId(v ?? "")}
                    >
                      <SelectTrigger className="w-full min-w-0">
                        <SelectValue placeholder="Sem serviço adicional">
                          {(v: string) =>
                            servicos.find((s) => s.id === v)?.nome ?? "Sem serviço adicional"
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nenhum">Sem serviço adicional</SelectItem>
                        {servicos.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {(material?.unidade === "m2" ||
                  servico?.formaCobranca === "m2") && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="largura">Largura (m)</Label>
                      <Input
                        id="largura"
                        type="number"
                        min="0"
                        step="0.01"
                        value={largura}
                        onChange={(e) => setLargura(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="altura">Altura (m)</Label>
                      <Input
                        id="altura"
                        type="number"
                        min="0"
                        step="0.01"
                        value={altura}
                        onChange={(e) => setAltura(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {material && (
                  <div className="flex flex-col gap-2 sm:w-48">
                    <Label htmlFor="quantidade">Quantidade</Label>
                    <Input
                      id="quantidade"
                      type="number"
                      min="1"
                      step="1"
                      value={quantidadeUnidades}
                      onChange={(e) => setQuantidadeUnidades(e.target.value)}
                    />
                    {material.unidade === "m2" && (
                      <p className="text-xs text-muted-foreground">
                        Peças com a largura e altura acima.
                      </p>
                    )}
                  </div>
                )}

                {servico?.formaCobranca === "hora" && (
                  <div className="flex flex-col gap-2 sm:w-48">
                    <Label htmlFor="horas">Horas estimadas</Label>
                    <Input
                      id="horas"
                      type="number"
                      min="0"
                      step="0.5"
                      value={horasEstimadas}
                      onChange={(e) => setHorasEstimadas(e.target.value)}
                    />
                  </div>
                )}

                {material && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="observacaoItem">
                        Observações do item <span className="font-normal text-muted-foreground">(opcional)</span>
                      </Label>
                      <Input
                        id="observacaoItem"
                        placeholder="Ex.: adesivo porta de vidro comum, aplicar pelo lado de dentro..."
                        value={observacaoItem}
                        onChange={(e) => setObservacaoItem(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="ajusteItem1">
                        Ajuste deste item (R$){" "}
                        <span className="font-normal text-muted-foreground">(opcional)</span>
                      </Label>
                      <Input
                        id="ajusteItem1"
                        type="number"
                        step="0.01"
                        value={ajusteManualItem}
                        onChange={(e) => setAjusteManualItem(e.target.value)}
                        placeholder="+ acréscimo ou - desconto"
                      />
                      <span className="text-[11px] text-muted-foreground">
                        (+) acréscimo ou (-) desconto só neste item
                      </span>
                    </div>
                  </div>
                )}

                <Separator />
                <div className="flex flex-col gap-3">
                  {extras.map((form, i) => (
                    <ItemAdicionalCard
                      key={form.id}
                      numero={i + 2}
                      form={form}
                      materiais={materiais}
                      servicos={servicos}
                      acabamentos={acabamentosDisponiveis}
                      onChange={(novo) =>
                        setExtras((atual) => atual.map((f) => (f.id === novo.id ? novo : f)))
                      }
                      onRemover={() =>
                        setExtras((atual) => atual.filter((f) => f.id !== form.id))
                      }
                    />
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setExtras((atual) => [
                        ...atual,
                        formVazio(`item-${Math.random().toString(36).slice(2, 10)}`),
                      ])
                    }
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Adicionar outro item
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {mostrarPasso(3) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 3 de 6 — "}Acabamentos
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {acabamentosDisponiveis.map((acabamento) => {
                  const ativo = Boolean(acabamentosAtivos[acabamento.id])
                  return (
                    <div
                      key={acabamento.id}
                      className="flex flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2"
                    >
                      <div className="min-w-32 flex-1">
                        <p className="text-sm font-medium">{acabamento.nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatarMoeda(acabamento.precoUnitario)} /{" "}
                          {acabamento.unidade}
                        </p>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Qtd."
                        className="w-20"
                        value={acabamentosQtd[acabamento.id] ?? ""}
                        onChange={(e) => setQtdAcabamento(acabamento.id, e.target.value)}
                        disabled={!ativo}
                      />
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Valor R$"
                        className="w-28"
                        value={acabamentosValorDireto[acabamento.id] ?? ""}
                        onChange={(e) =>
                          setAcabamentosValorDireto((prev) => ({
                            ...prev,
                            [acabamento.id]: e.target.value,
                          }))
                        }
                        disabled={!ativo}
                      />
                      <Switch
                        checked={ativo}
                        onCheckedChange={(v) => toggleAcabamento(acabamento.id, v)}
                      />
                    </div>
                  )
                })}
                {resultado && (
                  <div className="flex justify-between border-t border-border pt-3 text-sm">
                    <span className="text-muted-foreground">
                      Subtotal acabamentos
                    </span>
                    <span className="font-medium">
                      {formatarMoeda(resultado.subtotalAcabamentos)}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {mostrarPasso(4) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 4 de 6 — "}Instalação e logística
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">
                        Serviço de instalação
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Mão de obra + ajudantes
                      </p>
                    </div>
                    <Switch
                      checked={instalacaoIncluida}
                      onCheckedChange={setInstalacaoIncluida}
                    />
                  </div>
                  {instalacaoIncluida && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="horasInstalacao">
                          Horas de instalação
                        </Label>
                        <Input
                          id="horasInstalacao"
                          type="number"
                          min="0"
                          value={horasInstalacao}
                          onChange={(e) => setHorasInstalacao(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="custoHoraInstalacao">
                          Custo por hora (R$)
                        </Label>
                        <Input
                          id="custoHoraInstalacao"
                          type="number"
                          min="0"
                          value={custoHoraInstalacao}
                          onChange={(e) =>
                            setCustoHoraInstalacao(e.target.value)
                          }
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="numAjudantes">Nº de ajudantes</Label>
                        <Input
                          id="numAjudantes"
                          type="number"
                          min="0"
                          value={numAjudantes}
                          onChange={(e) => setNumAjudantes(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="diariaAjudante">
                          Diária por ajudante (R$)
                        </Label>
                        <Input
                          id="diariaAjudante"
                          type="number"
                          min="0"
                          value={diariaAjudante}
                          onChange={(e) => setDiariaAjudante(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <Separator />

                <div className="flex flex-col gap-2">
                  <Label>Equipamento de acesso</Label>
                  <Select
                    value={equipamentoId}
                    onValueChange={(v) => setEquipamentoId(v ?? equipamentoId)}
                  >
                    <SelectTrigger>
                      <SelectValue>
                        {(v: string) =>
                          equipamentosAcessoSeed.find((e) => e.id === v)?.nome
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {equipamentosAcessoSeed.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.nome}
                          {e.precoDiaria > 0
                            ? ` — ${formatarMoeda(e.precoDiaria)}/dia`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">
                        Deslocamento e logística
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Transporte, pedágio, alimentação
                      </p>
                    </div>
                    <Switch
                      checked={deslocamentoIncluido}
                      onCheckedChange={setDeslocamentoIncluido}
                    />
                  </div>
                  {deslocamentoIncluido && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="distanciaKm">
                          Distância (km ida+volta)
                        </Label>
                        <Input
                          id="distanciaKm"
                          type="number"
                          min="0"
                          value={distanciaKm}
                          onChange={(e) => setDistanciaKm(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="custoPorKm">Custo por km (R$)</Label>
                        <Input
                          id="custoPorKm"
                          type="number"
                          min="0"
                          step="0.1"
                          value={custoPorKm}
                          onChange={(e) => setCustoPorKm(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="pedagio">Pedágio (R$)</Label>
                        <Input
                          id="pedagio"
                          type="number"
                          min="0"
                          value={pedagio}
                          onChange={(e) => setPedagio(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="alimentacao">Alimentação (R$)</Label>
                        <Input
                          id="alimentacao"
                          type="number"
                          min="0"
                          value={alimentacao}
                          onChange={(e) => setAlimentacao(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {resultado && (
                  <div className="flex justify-between border-t border-border pt-3 text-sm font-medium">
                    <span>Total instalação + logística</span>
                    <span>
                      {formatarMoeda(
                        resultado.subtotalInstalacao +
                          resultado.subtotalDeslocamento
                      )}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {mostrarPasso(5) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 5 de 6 — "}Precificação e Condições de Pagamento
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label>Forma de pagamento</Label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "À vista", cond: "À vista", entrada: "100" },
                      { label: "Boleto", cond: "Boleto bancário (em até 3x)", entrada: "50" },
                      { label: "Cartão de crédito", cond: "Cartão de crédito (em até 3x)", entrada: "0" },
                      { label: "Débito", cond: "Cartão de débito", entrada: "100" },
                    ].map((forma) => {
                      const selecionado = condicoesPagamento.toLowerCase().includes(forma.label.toLowerCase())
                      return (
                        <button
                          key={forma.label}
                          type="button"
                          className={cn(
                            "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                            selecionado
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                          )}
                          onClick={() => {
                            setCondicoesPagamento(forma.cond)
                            if (forma.entrada !== undefined) {
                              setEntradaPercent(forma.entrada)
                              if (resultado?.total) {
                                const p = Number(forma.entrada)
                                setEntradaDinheiro(p > 0 ? ((resultado.total * p) / 100).toFixed(2) : "")
                              }
                            }
                          }}
                        >
                          {forma.label}
                        </button>
                      )
                    })}
                  </div>
                  <Input
                    value={condicoesPagamento}
                    onChange={(e) => setCondicoesPagamento(e.target.value)}
                    placeholder="Ex: Entrada + 3x no boleto, ou À vista com desconto"
                    className="mt-1"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="margem">Margem (%)</Label>
                    <Input
                      id="margem"
                      type="number"
                      min="0"
                      value={margemPercent}
                      onChange={(e) => setMargemPercent(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="acrescimo">Acréscimo (%)</Label>
                    <Input
                      id="acrescimo"
                      type="number"
                      min="0"
                      value={acrescimoPercent}
                      onChange={(e) => setAcrescimoPercent(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="desconto">Desconto (%)</Label>
                    <Input
                      id="desconto"
                      type="number"
                      min="0"
                      max="100"
                      value={descontoPercent}
                      onChange={(e) => setDescontoPercent(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="ajuste">
                      Ajuste em Dinheiro (R$)
                    </Label>
                    <Input
                      id="ajuste"
                      type="number"
                      step="0.01"
                      value={ajusteManual}
                      onChange={(e) => setAjusteManual(e.target.value)}
                      placeholder="+ acréscimo ou - desconto"
                    />
                    <span className="text-[11px] text-muted-foreground">
                      (+) acréscimo ou (-) desconto em R$
                    </span>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label>Imposto</Label>
                    <Select
                      value={impostoPercent}
                      onValueChange={(v) => setImpostoPercent(v ?? impostoPercent)}
                    >
                      <SelectTrigger>
                        <SelectValue>
                          {(v: string) => (v === "0" ? "Sem imposto" : `${v}%`)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">Sem imposto</SelectItem>
                        <SelectItem value="6">6%</SelectItem>
                        <SelectItem value="7">7%</SelectItem>
                        <SelectItem value="8">8%</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="validade">Validade do orçamento (dias)</Label>
                    <Input
                      id="validade"
                      type="number"
                      min="1"
                      value={validadeDias}
                      onChange={(e) => setValidadeDias(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="entrada">Entrada ao fechar (%)</Label>
                      <Input
                        id="entrada"
                        type="number"
                        min="0"
                        max="100"
                        value={entradaPercent}
                        onChange={(e) => {
                          setEntradaPercent(e.target.value)
                          const p = Number(e.target.value)
                          if (!isNaN(p) && resultado?.total) {
                            setEntradaDinheiro(p > 0 ? ((resultado.total * p) / 100).toFixed(2) : "")
                          }
                        }}
                        placeholder="Ex: 50"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="entradaDinheiro">Entrada em Dinheiro (R$)</Label>
                      <Input
                        id="entradaDinheiro"
                        type="number"
                        step="0.01"
                        min="0"
                        value={entradaDinheiro}
                        onChange={(e) => {
                          setEntradaDinheiro(e.target.value)
                          const v = Number(e.target.value)
                          if (!isNaN(v) && resultado?.total && resultado.total > 0) {
                            const p = Math.min(100, Math.max(0, Math.round((v / resultado.total) * 100)))
                            setEntradaPercent(String(p))
                          }
                        }}
                        placeholder={resultado ? `Ex: ${((resultado.total * 0.5) || 0).toFixed(2)}` : "R$"}
                      />
                    </div>
                  </div>

                  {/* Comissão do Colaborador na Fábrica */}
                  <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="comissaoColaborador" className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <span className="text-base">🪙</span>
                        <span>Comissão por Colaborador na Produção (%)</span>
                      </Label>
                      <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-black px-2 py-0.5">
                        Não dividido (para cada)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        id="comissaoColaborador"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={comissaoColaborador}
                        onChange={(e) => setComissaoColaborador(e.target.value)}
                        placeholder="Ex: 5"
                        className="h-10 text-sm font-bold bg-card"
                      />
                      <span className="text-sm font-black text-muted-foreground">%</span>
                    </div>
                    {resultado && Number(comissaoColaborador) > 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 font-bold mt-0.5">
                        👉 Cada colaborador que produzir esta peça receberá:{" "}
                        <strong className="text-sm underline text-amber-800 dark:text-amber-200">
                          {formatarMoeda((resultado.total * Number(comissaoColaborador)) / 100)}
                        </strong>
                      </p>
                    )}
                  </div>

                  {(() => {
                    const pct = entradaEfetiva(numeroOuZero(entradaPercent))
                    const tot = resultado?.total ?? 0
                    if (tot <= 0) return null
                    if (pct === null) {
                      return (
                        <div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground border border-border">
                          <p className="font-semibold text-foreground">
                            Pagamento à vista: <strong className="text-primary">{formatarMoeda(tot)}</strong>
                          </p>
                        </div>
                      )
                    }
                    const ent = Math.round(((tot * pct) / 100) * 100) / 100
                    const rest = Math.round((tot - ent) * 100) / 100
                    return (
                      <div className="rounded-md bg-muted/40 p-3 text-xs flex flex-col gap-2 border border-border">
                        <div className="flex justify-between font-medium text-foreground">
                          <span>Entrada ({pct}%): <strong className="text-primary">{formatarMoeda(ent)}</strong></span>
                          <span>Restante ({Math.round(100 - pct)}%): <strong className="text-primary">{formatarMoeda(rest)}</strong></span>
                        </div>
                      </div>
                    )
                  })()}
                </div>

                <p className="text-xs text-muted-foreground">
                  Margem, acréscimo e desconto são calculados sobre o custo, o imposto sobre o subtotal, e o ajuste em dinheiro entra no final. Os valores de entrada e restante saem automaticamente no PDF oficial do orçamento.
                </p>

                {resultado && (
                  <div className="flex flex-col gap-2 rounded-md border border-border p-4 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Custo base
                      </span>
                      <span>{formatarMoeda(resultado.custoBase)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Com margem ({margemPercent || 0}%)
                      </span>
                      <span>{formatarMoeda(resultado.comMargem)}</span>
                    </div>
                    {Number(acrescimoPercent) > 0 && (
                      <div className="flex justify-between text-amber-500">
                        <span>Acréscimo ({acrescimoPercent}%)</span>
                        <span>{formatarMoeda(resultado.comAcrescimo)}</span>
                      </div>
                    )}
                    {Number(descontoPercent) > 0 && (
                      <div className="flex justify-between text-emerald-500">
                        <span>Com desconto ({descontoPercent}%)</span>
                        <span>{formatarMoeda(resultado.comDesconto)}</span>
                      </div>
                    )}
                    {resultado.subtotalAjustesItens !== 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Ajustes por item (R$)</span>
                        <span className={resultado.subtotalAjustesItens < 0 ? "text-emerald-500" : "text-amber-500"}>
                          {formatarMoeda(resultado.subtotalAjustesItens)}
                        </span>
                      </div>
                    )}
                    {Number(ajusteManual) !== 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Ajuste geral (R$)</span>
                        <span>{formatarMoeda(Number(ajusteManual))}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {Number(impostoPercent) > 0 ? `Imposto (${impostoPercent}%)` : "Sem imposto"}
                      </span>
                      <span>{formatarMoeda(resultado.valorImposto)}</span>
                    </div>
                    <Separator />
                    <div className="flex justify-between text-base font-semibold">
                      <span>Total</span>
                      <span>{formatarMoeda(resultado.total)}</span>
                    </div>

                    {resultado.total > 0 && (
                      <div className="pt-2 flex justify-end">
                        <SimuladorMercadoPagoDialog
                          valorInicial={resultado.total}
                          nomeCliente={cliente?.nome}
                        />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {mostrarPasso(6) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {modoEdicao ? "" : "Etapa 6 de 6 — "}Foto ou vídeo do local {isMobile ? "(obrigatório no celular)" : "(opcional no PC)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <label
                  htmlFor="anexo"
                  className="flex cursor-pointer flex-col items-center gap-3 rounded-md border border-dashed border-border py-8 text-center hover:bg-accent transition-colors"
                >
                  {arquivo ? (
                    <>
                      {arquivo.type.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={URL.createObjectURL(arquivo)}
                          alt="Preview"
                          className="max-h-48 max-w-full rounded object-contain"
                        />
                      ) : (
                        <FileCheck2 className="h-10 w-10 text-primary" />
                      )}
                      <span className="text-sm font-medium">{arquivo.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {(arquivo.size / 1024 / 1024).toFixed(1)} MB — clique para trocar
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-8 w-8 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">
                        {isMobile
                          ? "Toque para anexar uma foto ou vídeo do local"
                          : "Clique para anexar uma foto ou vídeo (opcional)"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Máximo 50 MB
                      </span>
                    </>
                  )}
                </label>
                <input
                  id="anexo"
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-muted-foreground">
                  {isMobile
                    ? "Obrigatório para fechar o orçamento no celular."
                    : "Opcional no computador."}
                </p>
              </CardContent>
            </Card>
          )}

          {mostrarPasso(6) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Dados do orçamento (PDF)</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="condicoes">Condições de pagamento</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "À vista",
                      "Boleto",
                      "Débito",
                      "Cartão de crédito",
                      "50% entrada + 50% na entrega",
                      "30% entrada + 70% na entrega",
                    ].map((opcao) => (
                      <button
                        key={opcao}
                        type="button"
                        className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                        onClick={() => setCondicoesPagamento(opcao)}
                      >
                        {opcao}
                      </button>
                    ))}
                    {resultado && resultado.total > 0 && [1, 2, 3].map((n) => {
                      const entrada = entradaEfetiva(numeroOuZero(entradaPercent))
                      const valorEntrada = entrada ? Math.round(((resultado.total * entrada) / 100) * 100) / 100 : 0
                      const valorBase = entrada ? Math.round((resultado.total - valorEntrada) * 100) / 100 : resultado.total
                      const parcela = Math.round((valorBase / n) * 100) / 100
                      const ehBoleto = condicoesPagamento.toLowerCase().includes("boleto")
                      const sufixo = ehBoleto ? " no boleto" : ""
                      const texto = entrada
                        ? `Entrada de ${formatarMoeda(valorEntrada)} + ${n}x de ${formatarMoeda(parcela)}${sufixo}`
                        : n === 1
                        ? `À vista — ${formatarMoeda(resultado.total)}`
                        : `${n}x de ${formatarMoeda(parcela)}${sufixo} (sem juros)`
                      return (
                        <button
                          key={`parcela-${n}`}
                          type="button"
                          className="rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-xs text-primary hover:bg-primary/15"
                          onClick={() => setCondicoesPagamento(texto)}
                        >
                          {entrada ? `Entrada + ${n}x` : `${n}x`}
                        </button>
                      )
                    })}
                  </div>
                  <Input
                    id="condicoes"
                    value={condicoesPagamento}
                    onChange={(e) => setCondicoesPagamento(e.target.value)}
                    placeholder={textoCondicoesPagamento(numeroOuZero(entradaPercent))}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label>Mais fotos para o PDF (opcional)</Label>
                  <p className="text-xs text-muted-foreground">
                    A foto anexada acima já entra no PDF. Aqui você pode
                    adicionar outras e escrever legenda.
                  </p>
                  {fotos.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {fotos.map((f, i) => (
                        <div key={`${f.url}-${i}`} className="flex flex-col gap-2 rounded-md border border-border p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.url} alt="" className="h-28 w-full rounded object-contain" />
                          <div className="flex gap-2">
                            <Input
                              value={f.legenda}
                              placeholder="Legenda (ex: Placa)"
                              onChange={(e) =>
                                setFotos((atual) =>
                                  atual.map((x, j) => (j === i ? { ...x, legenda: e.target.value } : x))
                                )
                              }
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              aria-label="Remover foto"
                              onClick={() => setFotos((atual) => atual.filter((_, j) => j !== i))}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <label
                    htmlFor="fotos-pdf"
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border py-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
                  >
                    <Upload className="h-4 w-4" />
                    {enviandoFoto ? "Enviando…" : "Adicionar fotos"}
                  </label>
                  <input
                    id="fotos-pdf"
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={enviandoFoto}
                    onChange={(e) => {
                      adicionarFotos(e.target.files)
                      e.target.value = ""
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          <div className={modoEdicao ? "hidden" : "flex justify-between print:hidden"}>
            <Button
              variant="outline"
              onClick={() => irPara(passoAtual - 1)}
              disabled={passoAtual === 1}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Anterior
            </Button>
            {passoAtual < passos.length && (
              <Button
                disabled={pendenciasPassoAtual.length > 0}
                onClick={() => irPara(passoAtual + 1)}
              >
                Próximo
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
          {!modoEdicao && pendenciasPassoAtual.length > 0 && (
            <p className="-mt-3 rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-300 print:hidden">
              Falta: {pendenciasPassoAtual.join(", ")}.
            </p>
          )}
        </div>

        <div className="lg:col-span-1">
          <Card className="lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="text-base">Resumo do orçamento</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {resultado && extras.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-md bg-muted/40 p-2 text-xs">
                  {resultado.itens.map((parte, i) => {
                    const nome =
                      materiais.find((m) => m.id === parte.materialId)?.nome ?? "Material removido"
                    return (
                      <div key={i} className="flex justify-between gap-3">
                        <span className="min-w-0 break-words text-muted-foreground">
                          Item {i + 1} — {nome}
                        </span>
                        <span className="shrink-0">
                          {formatarMoeda(
                            parte.subtotalMaterial +
                              parte.subtotalMaoDeObra +
                              parte.subtotalAcabamentos
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-muted-foreground">Área</span>
                <span>
                  {resultado ? `${resultado.areaM2.toFixed(2)} m²` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Material</span>
                <span>
                  {resultado ? formatarMoeda(resultado.subtotalMaterial) : "—"}
                </span>
              </div>
              {material && (
                <div className="flex flex-col gap-0.5 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:gap-3">
                  <span className="shrink-0">
                    {extras.length > 0 ? "Consumo de material (item 1)" : "Consumo de material"}
                  </span>
                  <span className="min-w-0 break-words sm:text-right">
                    {quantidadeMaterialConsumida(item, material).toFixed(2)}{" "}
                    {material.unidade === "m2" ? "m²" : "un"} de{" "}
                    {material.nome}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Mão de obra</span>
                <span>
                  {resultado
                    ? formatarMoeda(resultado.subtotalMaoDeObra)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Acabamentos</span>
                <span>
                  {resultado
                    ? formatarMoeda(resultado.subtotalAcabamentos)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Instalação</span>
                <span>
                  {resultado
                    ? formatarMoeda(resultado.subtotalInstalacao)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deslocamento</span>
                <span>
                  {resultado
                    ? formatarMoeda(resultado.subtotalDeslocamento)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {Number(impostoPercent) > 0 ? `Imposto (${impostoPercent}%)` : "Sem imposto"}
                </span>
                <span>
                  {resultado ? formatarMoeda(resultado.valorImposto) : "—"}
                </span>
              </div>

              <Separator />

              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>
                  {resultado ? formatarMoeda(resultado.total) : formatarMoeda(0)}
                </span>
              </div>
              {orcamentoEditando?.totalFechado !== undefined &&
                resultado &&
                Math.abs(orcamentoEditando.totalFechado - resultado.total) > 0.005 && (
                  <div className="flex justify-between text-xs text-muted-foreground print:hidden">
                    <span>Antes da edição</span>
                    <span>{formatarMoeda(orcamentoEditando.totalFechado)}</span>
                  </div>
                )}
              <div className="flex justify-between text-xs text-muted-foreground print:hidden">
                <span>Válido até</span>
                <span>
                  {validoAte ? formatarData(validoAte.toISOString()) : "—"}
                </span>
              </div>

              <div className="flex flex-col gap-2 pt-4 print:hidden">
                {/* Orçamento novo: um botão só, que salva e já abre o PDF (gerar o PDF
                    sem salvar deixava mandar ao cliente um orçamento que não existe
                    no sistema). Na edição o orçamento já está salvo. */}
                {modoEdicao && (
                  <Button variant="outline" onClick={handleGerarPdf}>
                    <Printer className="mr-2 h-4 w-4" />
                    Gerar PDF
                  </Button>
                )}
                {modoEdicao ? (
                  <>
                    <Button disabled={!podeFechar || enviando} onClick={() => handleSalvarEdicao()}>
                      {enviando ? "Salvando..." : "Salvar Alterações"}
                    </Button>
                    {orcamentoEditando?.status === "aberto" && (
                      <Button
                        variant="secondary"
                        disabled={!podeFechar || enviando}
                        onClick={() => handleSalvarEdicao(true)}
                      >
                        Salvar e fechar orçamento
                      </Button>
                    )}
                  </>
                ) : (
                  <Button disabled={!podeFechar || enviando} onClick={handleFechar}>
                    {enviando
                      ? "Enviando..."
                      : offline
                        ? "Fechar Orçamento"
                        : "Fechar e gerar PDF"}
                  </Button>
                )}
                {!podeFechar && pendencias.length > 0 && (
                  <p className="rounded-md border border-red-400/50 bg-red-500/10 px-3 py-2 text-center text-sm font-medium text-red-600 dark:text-red-300">
                    Falta: {pendencias.join(", ")}.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      )}
    </div>
  )
}
