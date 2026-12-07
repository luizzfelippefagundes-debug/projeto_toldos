"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { useData } from "@/context/data-context"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { linkWhatsapp } from "@/lib/whatsapp"
import { linkGoogleMaps } from "@/lib/visitas"
import type { StatusVisitaTecnica, VisitaTecnica } from "@/lib/types"
import {
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Copy,
  ExternalLink,
  LayoutGrid,
  ListOrdered,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react"

const DIAS_SEMANA_COMPLETO = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
]

const DIAS_SEMANA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]

function paraIsoLocal(d: Date): string {
  const ano = d.getFullYear()
  const mes = String(d.getMonth() + 1).padStart(2, "0")
  const dia = String(d.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

function inicioDaSemana(referencia: Date): Date {
  const d = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate())
  const diaSemana = d.getDay()
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana
  d.setDate(d.getDate() + diff)
  return d
}

function somarDiasData(base: Date, dias: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  d.setDate(d.getDate() + dias)
  return d
}

function formatarDiaCurto(d: Date): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`
}

const HORARIOS_RAPIDOS = [
  "07:30",
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
  "18:00",
]

function montarSemanasDoMes(mesBase: Date): Date[][] {
  const ano = mesBase.getFullYear()
  const mes = mesBase.getMonth()
  const primeiroDia = new Date(ano, mes, 1)
  const ultimoDia = new Date(ano, mes + 1, 0)
  const inicioGrid = inicioDaSemana(primeiroDia)
  const fimGrid = somarDiasData(inicioDaSemana(ultimoDia), 6)

  const semanas: Date[][] = []
  let cursor = inicioGrid
  while (cursor <= fimGrid) {
    semanas.push(Array.from({ length: 7 }, (_, i) => somarDiasData(cursor, i)))
    cursor = somarDiasData(cursor, 7)
  }
  return semanas
}

function parseIsoLocal(iso: string): Date | null {
  const [ano, mes, dia] = iso.split("-").map(Number)
  if (!ano || !mes || !dia) return null
  return new Date(ano, mes - 1, dia)
}
function formatarDataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-")
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}

const STATUS_CONFIG: Record<
  StatusVisitaTecnica,
  { label: string; badgeClass: string; accentClass: string }
> = {
  agendada: {
    label: "Agendada",
    badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    accentClass: "border-l-amber-500",
  },
  realizada: {
    label: "Realizada",
    badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    accentClass: "border-l-emerald-500",
  },
  cancelada: {
    label: "Cancelada",
    badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
    accentClass: "border-l-rose-500/60",
  },
}

interface FormVisitaState {
  clienteId: string
  clienteNome: string
  clienteTelefone: string
  endereco: string
  data: string
  horario: string
  responsavel: string
  observacoes: string
  status: StatusVisitaTecnica
}

function formVazio(dataPadrao: string): FormVisitaState {
  return {
    clienteId: "",
    clienteNome: "",
    clienteTelefone: "",
    endereco: "",
    data: dataPadrao,
    horario: "09:00",
    responsavel: "",
    observacoes: "",
    status: "agendada",
  }
}

export default function VisitasTecnicasPage() {
  const { clientes } = useData()

  const hojeIso = useMemo(() => paraIsoLocal(new Date()), [])
  const [semanaInicio, setSemanaInicio] = useState<Date>(() => inicioDaSemana(new Date()))
  const [visitas, setVisitas] = useState<VisitaTecnica[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtroStatus, setFiltroStatus] = useState<StatusVisitaTecnica | "todas">("todas")
  const [busca, setBusca] = useState("")
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null)
  const [modoVisao, setModoVisao] = useState<"semana" | "roteiro">("semana")

  const [modalAberto, setModalAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState<FormVisitaState>(() => formVazio(paraIsoLocal(new Date())))
  const [salvando, setSalvando] = useState(false)

  const [modalSemanaAberto, setModalSemanaAberto] = useState(false)
  const [mesCalendario, setMesCalendario] = useState(() => {
    const h = new Date()
    return new Date(h.getFullYear(), h.getMonth(), 1)
  })

  const [buscaCliente, setBuscaCliente] = useState("")
  const [listaClientesAberta, setListaClientesAberta] = useState(false)
  const [calendarioFormAberto, setCalendarioFormAberto] = useState(false)
  const [mesCalendarioForm, setMesCalendarioForm] = useState(() => {
    const h = new Date()
    return new Date(h.getFullYear(), h.getMonth(), 1)
  })
  const [seletorHoraAberto, setSeletorHoraAberto] = useState(false)
  const [notificarClienteWhatsapp, setNotificarClienteWhatsapp] = useState(true)

  const diasDaSemana = useMemo(
    () => Array.from({ length: 7 }, (_, i) => somarDiasData(semanaInicio, i)),
    [semanaInicio]
  )

  const inicioIso = useMemo(() => paraIsoLocal(diasDaSemana[0]), [diasDaSemana])
  const fimIso = useMemo(() => paraIsoLocal(diasDaSemana[6]), [diasDaSemana])

  const carregarVisitas = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await fetch(`/api/visitas?inicio=${inicioIso}&fim=${fimIso}`, {
        cache: "no-store",
      })
      if (!res.ok) throw new Error("Erro ao carregar visitas")
      const dados: VisitaTecnica[] = await res.json()
      setVisitas(dados)
    } catch {
      toast.error("Não foi possível carregar as visitas da semana.")
    } finally {
      setCarregando(false)
    }
  }, [inicioIso, fimIso])

  useEffect(() => {
    carregarVisitas()
  }, [carregarVisitas])

  const abrirNovaVisita = (dataPadrao?: string) => {
    const dataAlvo = dataPadrao || diaSelecionado || hojeIso
    const dt = parseIsoLocal(dataAlvo) ?? new Date()
    setEditandoId(null)
    setForm(formVazio(dataAlvo))
    setMesCalendarioForm(new Date(dt.getFullYear(), dt.getMonth(), 1))
    setCalendarioFormAberto(false)
    setSeletorHoraAberto(false)
    setBuscaCliente("")
    setListaClientesAberta(false)
    setNotificarClienteWhatsapp(true)
    setModalAberto(true)
  }

  const abrirEdicao = (v: VisitaTecnica) => {
    const dt = parseIsoLocal(v.data) ?? new Date()
    setEditandoId(v.id)
    setForm({
      clienteId: v.clienteId ?? "",
      clienteNome: v.clienteNome,
      clienteTelefone: v.clienteTelefone ?? "",
      endereco: v.endereco,
      data: v.data,
      horario: v.horario,
      responsavel: v.responsavel ?? "",
      observacoes: v.observacoes ?? "",
      status: v.status,
    })
    setMesCalendarioForm(new Date(dt.getFullYear(), dt.getMonth(), 1))
    setCalendarioFormAberto(false)
    setSeletorHoraAberto(false)
    setBuscaCliente("")
    setListaClientesAberta(false)
    setNotificarClienteWhatsapp(true)
    setModalAberto(true)
  }

  const selecionarCliente = (clienteId: string | null) => {
    if (!clienteId) {
      setForm((prev) => ({ ...prev, clienteId: "" }))
      setListaClientesAberta(false)
      return
    }
    const c = clientes.find((item) => item.id === clienteId)
    if (!c) return
    setForm((prev) => ({
      ...prev,
      clienteId: c.id,
      clienteNome: c.nome,
      clienteTelefone: c.telefone ?? "",
    }))
    setBuscaCliente("")
    setListaClientesAberta(false)
  }

  const clientesFiltrados = useMemo(() => {
    const q = buscaCliente.trim().toLowerCase()
    if (!q) return clientes.slice(0, 30)
    return clientes
      .filter(
        (c) =>
          c.nome.toLowerCase().includes(q) ||
          (c.telefone && c.telefone.toLowerCase().includes(q))
      )
      .slice(0, 30)
  }, [clientes, buscaCliente])

  const semanasDoMes = useMemo(() => montarSemanasDoMes(mesCalendario), [mesCalendario])
  const semanasDoMesForm = useMemo(() => montarSemanasDoMes(mesCalendarioForm), [mesCalendarioForm])

  const selecionarSemanaPorData = (d: Date) => {
    setSemanaInicio(inicioDaSemana(d))
    setDiaSelecionado(null)
    setModalSemanaAberto(false)
  }

  const salvarVisita = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.clienteNome.trim() || !form.endereco.trim() || !form.data || !form.horario) {
      toast.error("Preencha cliente, endereço, data e horário.")
      return
    }

    setSalvando(true)
    try {
      const payload = {
        clienteId: form.clienteId || undefined,
        clienteNome: form.clienteNome.trim(),
        clienteTelefone: form.clienteTelefone.trim() || undefined,
        endereco: form.endereco.trim(),
        data: form.data,
        horario: form.horario,
        responsavel: form.responsavel.trim() || undefined,
        observacoes: form.observacoes.trim() || undefined,
        status: form.status,
        notificarCliente: !editandoId ? notificarClienteWhatsapp : undefined,
      }

      const res = await fetch(editandoId ? `/api/visitas/${editandoId}` : "/api/visitas", {
        method: editandoId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err?.erro || "Erro ao salvar visita")
      }

      const salvo = await res.json().catch(() => ({}))
      if (editandoId) {
        toast.success("Visita atualizada!")
      } else if (notificarClienteWhatsapp && form.clienteTelefone.trim()) {
        toast.success(
          salvo?.clienteNotificado
            ? "Visita marcada e cliente avisado no WhatsApp!"
            : "Visita marcada! (Não foi possível enviar o WhatsApp agora.)"
        )
      } else {
        toast.success("Visita técnica marcada!")
      }
      setModalAberto(false)
      await carregarVisitas()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar visita")
    } finally {
      setSalvando(false)
    }
  }

  const alterarStatus = async (v: VisitaTecnica, status: StatusVisitaTecnica) => {
    try {
      const res = await fetch(`/api/visitas/${v.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) throw new Error()
      setVisitas((prev) => prev.map((item) => (item.id === v.id ? { ...item, status } : item)))
      toast.success(`Visita marcada como ${STATUS_CONFIG[status].label.toLowerCase()}.`)
    } catch {
      toast.error("Erro ao atualizar status da visita.")
    }
  }

  const excluirVisita = async (v: VisitaTecnica) => {
    if (!window.confirm(`Excluir a visita de ${v.clienteNome} em ${formatarDataBr(v.data)}?`)) return
    try {
      const res = await fetch(`/api/visitas/${v.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      setVisitas((prev) => prev.filter((item) => item.id !== v.id))
      toast.success("Visita excluída.")
    } catch {
      toast.error("Erro ao excluir visita.")
    }
  }

  const copiarEndereco = async (endereco: string) => {
    try {
      await navigator.clipboard.writeText(endereco)
      toast.success("Endereço copiado!")
    } catch {
      toast.error("Não foi possível copiar o endereço.")
    }
  }

  const visitasFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return visitas.filter((v) => {
      if (filtroStatus !== "todas" && v.status !== filtroStatus) return false
      if (diaSelecionado && v.data !== diaSelecionado) return false
      if (q) {
        const bate =
          v.clienteNome.toLowerCase().includes(q) ||
          v.endereco.toLowerCase().includes(q) ||
          (v.responsavel && v.responsavel.toLowerCase().includes(q)) ||
          (v.observacoes && v.observacoes.toLowerCase().includes(q))
        if (!bate) return false
      }
      return true
    })
  }, [visitas, filtroStatus, diaSelecionado, busca])

  const contadores = useMemo(() => {
    let agendadas = 0
    let realizadas = 0
    let canceladas = 0
    let hoje = 0
    let proximaHoje: string | null = null

    for (const v of visitas) {
      if (v.status === "agendada") agendadas++
      else if (v.status === "realizada") realizadas++
      else if (v.status === "cancelada") canceladas++
      if (v.data === hojeIso && v.status === "agendada") {
        hoje++
        if (!proximaHoje || v.horario < proximaHoje) proximaHoje = v.horario
      }
    }
    return { total: visitas.length, agendadas, realizadas, canceladas, hoje, proximaHoje }
  }, [visitas, hojeIso])

  const visitasPorDia = useMemo(() => {
    const mapa = new Map<string, VisitaTecnica[]>()
    for (const dia of diasDaSemana) {
      mapa.set(paraIsoLocal(dia), [])
    }
    for (const v of visitasFiltradas) {
      const lista = mapa.get(v.data)
      if (lista) lista.push(v)
    }
    return mapa
  }, [diasDaSemana, visitasFiltradas])

  const contagemBrutaPorDia = useMemo(() => {
    const mapa = new Map<string, number>()
    for (const v of visitas) {
      if (v.status === "cancelada") continue
      mapa.set(v.data, (mapa.get(v.data) ?? 0) + 1)
    }
    return mapa
  }, [visitas])

  const diasParaExibir = useMemo(() => {
    if (!diaSelecionado) return diasDaSemana
    return diasDaSemana.filter((d) => paraIsoLocal(d) === diaSelecionado)
  }, [diasDaSemana, diaSelecionado])

  const renderCardVisita = (v: VisitaTecnica) => {
    const st = STATUS_CONFIG[v.status]
    const zapUrl = v.clienteTelefone
      ? linkWhatsapp(
          v.clienteTelefone,
          `Olá, ${v.clienteNome.split(" ")[0]}! Tudo bem? Confirmando nossa visita técnica no dia ${formatarDataBr(v.data)} às ${v.horario}.`
        )
      : null

    return (
      <div
        key={v.id}
        className={cn(
          "group rounded-xl border border-l-4 bg-card/90 p-3.5 shadow-xs transition-all hover:border-border/90 hover:shadow-sm space-y-3",
          st.accentClass,
          v.status === "cancelada" && "opacity-60"
        )}
      >
        {/* Topo: horário + status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
              <Clock className="h-3.5 w-3.5" />
              {v.horario}
            </span>
            {v.responsavel && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <User className="h-3 w-3" />
                {v.responsavel}
              </span>
            )}
          </div>
          <Badge variant="outline" className={cn("text-[10px] font-semibold", st.badgeClass)}>
            {st.label}
          </Badge>
        </div>

        {/* Cliente */}
        <div className="space-y-0.5">
          <p className="font-semibold text-sm leading-snug text-foreground">{v.clienteNome}</p>
          {v.clienteTelefone && (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Phone className="h-3 w-3" />
              {v.clienteTelefone}
            </p>
          )}
        </div>

        {/* Endereço ("onde ir") */}
        <div className="rounded-lg border border-border/60 bg-muted/35 p-2.5 space-y-2">
          <div className="flex items-start gap-2 text-xs">
            <MapPin className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
            <span className="leading-relaxed break-words font-medium text-foreground/90">
              {v.endereco}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={linkGoogleMaps(v.endereco)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/25 transition-colors"
            >
              <Navigation className="h-3 w-3" />
              Abrir no Maps
              <ExternalLink className="h-2.5 w-2.5 opacity-75" />
            </a>
            <button
              type="button"
              onClick={() => copiarEndereco(v.endereco)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              Copiar
            </button>
          </div>
        </div>

        {/* Observações */}
        {v.observacoes && (
          <p className="text-xs text-muted-foreground border-l-2 border-muted-foreground/30 pl-2.5 leading-relaxed">
            {v.observacoes}
          </p>
        )}

        {/* Rodapé de ações */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/60">
          {zapUrl && (
            <a
              href={zapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition-colors"
            >
              <MessageCircle className="h-3 w-3" />
              WhatsApp
            </a>
          )}

          {v.status === "agendada" ? (
            <>
              <button
                type="button"
                onClick={() => alterarStatus(v, "realizada")}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-3 w-3" />
                Concluir
              </button>
              <button
                type="button"
                onClick={() => alterarStatus(v, "cancelada")}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <XCircle className="h-3 w-3" />
                Cancelar
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => alterarStatus(v, "agendada")}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium bg-muted hover:bg-muted/80 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reabrir
            </button>
          )}

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => abrirEdicao(v)}
              className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Editar visita"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => excluirVisita(v)}
              className="p-1.5 rounded-md hover:bg-rose-500/15 text-muted-foreground hover:text-rose-500 transition-colors cursor-pointer"
              title="Excluir visita"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-4 md:p-6 pb-24 md:pb-8 max-w-7xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-primary/15 text-primary shrink-0">
              <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            Visitas Técnicas
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Agenda da semana, horários e endereços para atendimento externo.
          </p>
        </div>

        <Button onClick={() => abrirNovaVisita()} className="w-full sm:w-auto gap-2 h-10 px-4 font-semibold cursor-pointer">
          <Plus className="h-4 w-4" />
          Marcar Visita
        </Button>
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border bg-card p-3 sm:p-4 flex items-center gap-3">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <CalendarClock className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium truncate">Visitas Hoje</p>
            <p className="text-xl sm:text-2xl font-bold leading-tight">{contadores.hoje}</p>
            {contadores.proximaHoje ? (
              <p className="text-[11px] text-primary font-medium truncate">
                Próxima às {contadores.proximaHoje}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground truncate">para hoje</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-3 sm:p-4 flex items-center gap-3">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
            <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium truncate">Agendadas</p>
            <p className="text-xl sm:text-2xl font-bold leading-tight">{contadores.agendadas}</p>
            <p className="text-[11px] text-muted-foreground truncate">pendentes</p>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-3 sm:p-4 flex items-center gap-3">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium truncate">Realizadas</p>
            <p className="text-xl sm:text-2xl font-bold leading-tight text-emerald-500">{contadores.realizadas}</p>
            <p className="text-[11px] text-muted-foreground truncate">concluídas</p>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-3 sm:p-4 flex items-center gap-3">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-muted text-foreground/80 flex items-center justify-center shrink-0">
            <MapPin className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium truncate">Na Semana</p>
            <p className="text-xl sm:text-2xl font-bold leading-tight">{contadores.total}</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {contadores.canceladas > 0 ? `${contadores.canceladas} cancelada(s)` : "agendamentos"}
            </p>
          </div>
        </div>
      </div>

      {/* Barra de controles */}
      <div className="rounded-xl border bg-card p-3 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0 cursor-pointer"
                onClick={() => {
                  setSemanaInicio((prev) => somarDiasData(prev, -7))
                  setDiaSelecionado(null)
                }}
                title="Semana anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setMesCalendario(new Date(semanaInicio.getFullYear(), semanaInicio.getMonth(), 1))
                  setModalSemanaAberto(true)
                }}
                className="h-9 gap-1.5 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold cursor-pointer min-w-0"
                title="Clique para escolher uma semana no calendário"
              >
                <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                <span className="truncate">
                  {formatarDiaCurto(diasDaSemana[0])} – {formatarDiaCurto(diasDaSemana[6])}/{diasDaSemana[6].getFullYear()}
                </span>
              </Button>

              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0 cursor-pointer"
                onClick={() => {
                  setSemanaInicio((prev) => somarDiasData(prev, 7))
                  setDiaSelecionado(null)
                }}
                title="Próxima semana"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSemanaInicio(inicioDaSemana(new Date()))
                setDiaSelecionado(null)
              }}
              className="h-9 px-2.5 text-xs font-medium shrink-0 cursor-pointer"
            >
              Hoje
            </Button>
          </div>

          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-0">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar cliente, endereço..."
                className="pl-9 h-9 text-sm"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setModoVisao("semana")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  modoVisao === "semana"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Semana</span>
              </button>
              <button
                type="button"
                onClick={() => setModoVisao("roteiro")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  modoVisao === "roteiro"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Roteiro</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0 sm:flex-wrap">
            <button
              type="button"
              onClick={() => setDiaSelecionado(null)}
              className={cn(
                "shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer border",
                diaSelecionado === null
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background/60 text-muted-foreground border-border/60 hover:text-foreground"
              )}
            >
              Todos
            </button>
            {diasDaSemana.map((dia) => {
              const iso = paraIsoLocal(dia)
              const ehHoje = iso === hojeIso
              const qtd = contagemBrutaPorDia.get(iso) ?? 0
              const ativo = diaSelecionado === iso
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setDiaSelecionado(ativo ? null : iso)}
                  className={cn(
                    "shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border",
                    ativo
                      ? "bg-primary text-primary-foreground border-primary font-semibold"
                      : ehHoje
                      ? "border-primary/50 bg-primary/10 text-primary font-semibold"
                      : "bg-background/60 text-muted-foreground border-border/60 hover:text-foreground"
                  )}
                >
                  <span>{DIAS_SEMANA_CURTO[dia.getDay()]}</span>
                  <span className="opacity-80">{formatarDiaCurto(dia)}</span>
                  {qtd > 0 && (
                    <span
                      className={cn(
                        "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold",
                        ativo
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-primary/20 text-primary"
                      )}
                    >
                      {qtd}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 xl:pb-0 sm:flex-wrap">
            {(
              [
                { id: "todas", label: `Todas (${contadores.total})` },
                { id: "agendada", label: `Agendadas (${contadores.agendadas})` },
                { id: "realizada", label: `Realizadas (${contadores.realizadas})` },
                { id: "cancelada", label: `Canceladas (${contadores.canceladas})` },
              ] as const
            ).map((f) => (
              <Button
                key={f.id}
                variant={filtroStatus === f.id ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setFiltroStatus(f.id)}
                className="h-7 shrink-0 text-xs cursor-pointer"
              >
                {f.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Conteúdo principal */}
      {carregando ? (
        <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
          Carregando agendamentos da semana...
        </div>
      ) : modoVisao === "roteiro" ? (
        visitasFiltradas.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card/50 p-10 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Nenhuma visita encontrada com os filtros atuais.
            </p>
            <Button onClick={() => abrirNovaVisita()} size="sm" className="gap-1.5 cursor-pointer">
              <Plus className="h-4 w-4" />
              Marcar primeira visita
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {diasParaExibir.map((dia) => {
              const iso = paraIsoLocal(dia)
              const lista = visitasPorDia.get(iso) ?? []
              if (lista.length === 0) return null
              const ehHoje = iso === hojeIso

              return (
                <div key={iso} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">
                        {DIAS_SEMANA_COMPLETO[dia.getDay()]} · {formatarDiaCurto(dia)}
                      </h2>
                      {ehHoje && (
                        <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px]">
                          Hoje
                        </Badge>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => abrirNovaVisita(iso)}
                      className="h-7 text-xs gap-1 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Marcar neste dia
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {lista.map(renderCardVisita)}
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {diasParaExibir.map((dia) => {
            const iso = paraIsoLocal(dia)
            const ehHoje = iso === hojeIso
            const lista = visitasPorDia.get(iso) ?? []
            const nomeDia = DIAS_SEMANA_COMPLETO[dia.getDay()]

            return (
              <div
                key={iso}
                className={cn(
                  "rounded-xl border bg-card/70 flex flex-col overflow-hidden",
                  ehHoje && "border-primary/60 ring-1 ring-primary/20 bg-card"
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-between px-4 py-2.5 border-b",
                    ehHoje ? "bg-primary/10" : "bg-muted/30"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{nomeDia}</span>
                    <span className="text-xs text-muted-foreground">{formatarDiaCurto(dia)}</span>
                    {ehHoje && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary text-primary">
                        Hoje
                      </Badge>
                    )}
                    {lista.length > 0 && (
                      <span className="text-[11px] text-muted-foreground font-medium">
                        · {lista.length}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => abrirNovaVisita(iso)}
                    className="h-7 px-2 text-xs gap-1 cursor-pointer"
                    title="Marcar visita neste dia"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Marcar
                  </Button>
                </div>

                <div className="p-3 space-y-2.5 flex-1">
                  {lista.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => abrirNovaVisita(iso)}
                      className="w-full rounded-lg border border-dashed border-border/60 py-4 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                    >
                      Livre — clique para marcar visita
                    </button>
                  ) : (
                    lista.map(renderCardVisita)
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de criação / edição */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <DialogHeader className="min-w-0 pr-6">
            <DialogTitle>{editandoId ? "Editar Visita Técnica" : "Marcar Visita Técnica"}</DialogTitle>
            <DialogDescription>
              Informe o cliente, o horário e o endereço de onde ir.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarVisita} className="space-y-4 min-w-0">
            <div className="space-y-1.5 relative min-w-0">
              <Label>Cliente cadastrado (opcional)</Label>
              <div className="flex items-center gap-2 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setListaClientesAberta((prev) => !prev)}
                  className="w-full min-w-0 justify-between font-normal cursor-pointer"
                >
                  <span className="truncate">
                    {form.clienteId
                      ? clientes.find((c) => c.id === form.clienteId)?.nome ?? form.clienteNome
                      : "Buscar cliente cadastrado (ou digite abaixo)"}
                  </span>
                  <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
                </Button>
                {form.clienteId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => selecionarCliente(null)}
                    title="Limpar vínculo com cliente"
                    className="shrink-0 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {listaClientesAberta && (
                <div className="rounded-lg border bg-popover p-2 shadow-md space-y-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      value={buscaCliente}
                      onChange={(e) => setBuscaCliente(e.target.value)}
                      placeholder="Buscar por nome ou telefone..."
                      className="pl-8 h-8 text-xs"
                      autoFocus
                    />
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-0.5">
                    {clientesFiltrados.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-3">
                        Nenhum cliente encontrado.
                      </p>
                    ) : (
                      clientesFiltrados.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selecionarCliente(c.id)}
                          className={cn(
                            "w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer",
                            form.clienteId === c.id && "bg-accent font-semibold"
                          )}
                        >
                          <span className="truncate">{c.nome}</span>
                          <span className="flex items-center gap-1.5 text-muted-foreground shrink-0">
                            {c.telefone}
                            {form.clienteId === c.id && <Check className="h-3.5 w-3.5 text-primary" />}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="visita-nome">Nome do cliente *</Label>
                <Input
                  id="visita-nome"
                  value={form.clienteNome}
                  onChange={(e) => setForm((p) => ({ ...p, clienteNome: e.target.value }))}
                  placeholder="Ex: João Silva"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="visita-tel">Telefone / WhatsApp</Label>
                <Input
                  id="visita-tel"
                  value={form.clienteTelefone}
                  onChange={(e) => setForm((p) => ({ ...p, clienteTelefone: e.target.value }))}
                  placeholder="(27) 99999-9999"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Data *</Label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCalendarioFormAberto((prev) => !prev)
                    setSeletorHoraAberto(false)
                    setListaClientesAberta(false)
                  }}
                  className="w-full justify-between font-normal cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">
                      {(() => {
                        const dt = parseIsoLocal(form.data)
                        if (!dt) return formatarDataBr(form.data)
                        return `${DIAS_SEMANA_CURTO[dt.getDay()]}, ${formatarDataBr(form.data)}`
                      })()}
                    </span>
                  </span>
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
                </Button>
              </div>

              <div className="space-y-1.5">
                <Label>Horário *</Label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSeletorHoraAberto((prev) => !prev)
                    setCalendarioFormAberto(false)
                    setListaClientesAberta(false)
                  }}
                  className="w-full justify-between font-normal cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-medium">{form.horario}</span>
                  </span>
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
                </Button>
              </div>
            </div>

            {calendarioFormAberto && (
              <div className="rounded-xl border bg-popover p-3 shadow-md space-y-2.5">
                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 cursor-pointer"
                    onClick={() =>
                      setMesCalendarioForm((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                    }
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs font-semibold capitalize">
                    {mesCalendarioForm.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 cursor-pointer"
                    onClick={() =>
                      setMesCalendarioForm((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                    }
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-muted-foreground">
                  <span>Seg</span>
                  <span>Ter</span>
                  <span>Qua</span>
                  <span>Qui</span>
                  <span>Sex</span>
                  <span>Sáb</span>
                  <span>Dom</span>
                </div>

                <div className="space-y-0.5">
                  {semanasDoMesForm.map((semana) => (
                    <div key={paraIsoLocal(semana[0])} className="grid grid-cols-7 gap-0.5">
                      {semana.map((dia) => {
                        const iso = paraIsoLocal(dia)
                        const noMes = dia.getMonth() === mesCalendarioForm.getMonth()
                        const selecionado = iso === form.data
                        const ehHoje = iso === hojeIso
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={() => {
                              setForm((p) => ({ ...p, data: iso }))
                              setCalendarioFormAberto(false)
                            }}
                            className={cn(
                              "h-8 rounded-md text-xs font-medium transition-colors cursor-pointer",
                              !noMes && "opacity-30",
                              selecionado
                                ? "bg-primary text-primary-foreground font-bold"
                                : ehHoje
                                ? "bg-primary/15 text-primary font-semibold hover:bg-primary/25"
                                : "hover:bg-accent"
                            )}
                          >
                            {dia.getDate()}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 pt-1.5 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs cursor-pointer"
                    onClick={() => {
                      setForm((p) => ({ ...p, data: hojeIso }))
                      setCalendarioFormAberto(false)
                    }}
                  >
                    Hoje
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs cursor-pointer"
                    onClick={() => {
                      setForm((p) => ({ ...p, data: paraIsoLocal(somarDiasData(new Date(), 1)) }))
                      setCalendarioFormAberto(false)
                    }}
                  >
                    Amanhã
                  </Button>
                </div>
              </div>
            )}

            {seletorHoraAberto && (
              <div className="rounded-xl border bg-popover p-3 shadow-md space-y-2.5">
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                  {HORARIOS_RAPIDOS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        setForm((p) => ({ ...p, horario: h }))
                        setSeletorHoraAberto(false)
                      }}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-medium border transition-colors cursor-pointer",
                        form.horario === h
                          ? "bg-primary text-primary-foreground border-primary font-bold"
                          : "bg-background hover:bg-accent border-border/60"
                      )}
                    >
                      {h}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1.5 border-t">
                  <Label htmlFor="visita-hora-manual" className="text-xs text-muted-foreground shrink-0">
                    Outro horário:
                  </Label>
                  <Input
                    id="visita-hora-manual"
                    value={form.horario}
                    onChange={(e) => setForm((p) => ({ ...p, horario: e.target.value }))}
                    placeholder="09:15"
                    maxLength={5}
                    className="h-8 w-24 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs ml-auto cursor-pointer"
                    onClick={() => setSeletorHoraAberto(false)}
                  >
                    OK
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="visita-endereco">Endereço (onde ir) *</Label>
              <Input
                id="visita-endereco"
                value={form.endereco}
                onChange={(e) => setForm((p) => ({ ...p, endereco: e.target.value }))}
                placeholder="Rua, número, bairro, cidade ou referência"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="visita-resp">Responsável (opcional)</Label>
                <Input
                  id="visita-resp"
                  value={form.responsavel}
                  onChange={(e) => setForm((p) => ({ ...p, responsavel: e.target.value }))}
                  placeholder="Quem vai fazer a visita"
                />
              </div>

              {editandoId && (
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(v) => {
                      if (v) setForm((p) => ({ ...p, status: v as StatusVisitaTecnica }))
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="agendada">Agendada</SelectItem>
                      <SelectItem value="realizada">Realizada</SelectItem>
                      <SelectItem value="cancelada">Cancelada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visita-obs">Observações (opcional)</Label>
              <Textarea
                id="visita-obs"
                value={form.observacoes}
                onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
                placeholder="Ex: Medir fachada para toldo articulado, levar catálogo de lonas..."
                rows={3}
              />
            </div>

            {!editandoId && (
              <label className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/30 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificarClienteWhatsapp}
                  onChange={(e) => setNotificarClienteWhatsapp(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer"
                />
                <span className="space-y-0.5">
                  <span className="block font-semibold text-foreground">
                    Avisar cliente no WhatsApp agora
                  </span>
                  <span className="block text-muted-foreground">
                    O robô confirma data, horário e endereço na hora (se tiver telefone). Lembretes automáticos também são enviados antes da visita.
                  </span>
                </span>
              </label>
            )}

            <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
                className="cursor-pointer"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando} className="cursor-pointer">
                {salvando ? "Salvando..." : editandoId ? "Salvar" : "Marcar Visita"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal para escolher semana com calendário inline */}
      <Dialog open={modalSemanaAberto} onOpenChange={setModalSemanaAberto}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-sm max-h-[90dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Escolher Semana</DialogTitle>
            <DialogDescription>
              Clique em qualquer dia do calendário para abrir a semana.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Cabeçalho do mês */}
            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 cursor-pointer"
                onClick={() =>
                  setMesCalendario((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-semibold capitalize">
                {mesCalendario.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 cursor-pointer"
                onClick={() =>
                  setMesCalendario((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                }
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {/* Grade do calendário por semanas */}
            <div className="space-y-1">
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted-foreground pb-1">
                <span>Seg</span>
                <span>Ter</span>
                <span>Qua</span>
                <span>Qui</span>
                <span>Sex</span>
                <span>Sáb</span>
                <span>Dom</span>
              </div>

              <div className="space-y-1">
                {semanasDoMes.map((semana) => {
                  const semanaIso = paraIsoLocal(semana[0])
                  const semanaAtiva = semanaIso === inicioIso
                  return (
                    <button
                      key={semanaIso}
                      type="button"
                      onClick={() => selecionarSemanaPorData(semana[0])}
                      className={cn(
                        "w-full grid grid-cols-7 rounded-lg py-1.5 text-center text-xs transition-colors cursor-pointer",
                        semanaAtiva
                          ? "bg-primary/20 text-primary font-bold ring-1 ring-primary/40"
                          : "hover:bg-accent"
                      )}
                    >
                      {semana.map((dia) => {
                        const iso = paraIsoLocal(dia)
                        const noMes = dia.getMonth() === mesCalendario.getMonth()
                        const ehHoje = iso === hojeIso
                        return (
                          <span
                            key={iso}
                            className={cn(
                              "mx-auto flex h-7 w-7 items-center justify-center rounded-full",
                              !noMes && "opacity-35",
                              ehHoje && "bg-primary text-primary-foreground font-bold"
                            )}
                          >
                            {dia.getDate()}
                          </span>
                        )
                      })}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Atalhos rápidos */}
            <div className="flex flex-wrap gap-1.5 pt-2 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs cursor-pointer"
                onClick={() => selecionarSemanaPorData(new Date())}
              >
                Esta semana
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs cursor-pointer"
                onClick={() => selecionarSemanaPorData(somarDiasData(new Date(), 7))}
              >
                Próxima semana
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs cursor-pointer"
                onClick={() => selecionarSemanaPorData(somarDiasData(new Date(), 14))}
              >
                Daqui 2 semanas
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
