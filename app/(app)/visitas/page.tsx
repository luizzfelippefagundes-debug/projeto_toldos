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
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
  XCircle,
} from "lucide-react"

const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
]

function paraIsoLocal(d: Date): string {
  const ano = d.getFullYear()
  const mes = String(d.getMonth() + 1).padStart(2, "0")
  const dia = String(d.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

function inicioDaSemana(referencia: Date): Date {
  const d = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate())
  const diaSemana = d.getDay() // 0 = dom, 1 = seg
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

const STATUS_CONFIG: Record<
  StatusVisitaTecnica,
  { label: string; badgeClass: string }
> = {
  agendada: {
    label: "Agendada",
    badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  realizada: {
    label: "Realizada",
    badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
  cancelada: {
    label: "Cancelada",
    badgeClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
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

  const [modalAberto, setModalAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState<FormVisitaState>(() => formVazio(paraIsoLocal(new Date())))
  const [salvando, setSalvando] = useState(false)

  // Modal de seleção de semana/data
  const [modalSemanaAberto, setModalSemanaAberto] = useState(false)
  const [dataIrPara, setDataIrPara] = useState(() => paraIsoLocal(new Date()))

  // Busca de cliente cadastrado no modal de visita
  const [buscaCliente, setBuscaCliente] = useState("")
  const [listaClientesAberta, setListaClientesAberta] = useState(false)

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
    setEditandoId(null)
    setForm(formVazio(dataPadrao || hojeIso))
    setBuscaCliente("")
    setListaClientesAberta(false)
    setModalAberto(true)
  }

  const abrirEdicao = (v: VisitaTecnica) => {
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
    setBuscaCliente("")
    setListaClientesAberta(false)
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

  const irParaDataSemana = (isoData: string) => {
    if (!isoData) return
    const [ano, mes, dia] = isoData.split("-").map(Number)
    if (!ano || !mes || !dia) return
    setSemanaInicio(inicioDaSemana(new Date(ano, mes - 1, dia)))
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

      toast.success(editandoId ? "Visita atualizada!" : "Visita técnica marcada!")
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
    if (!window.confirm(`Excluir a visita de ${v.clienteNome} em ${v.data}?`)) return
    try {
      const res = await fetch(`/api/visitas/${v.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      setVisitas((prev) => prev.filter((item) => item.id !== v.id))
      toast.success("Visita excluída.")
    } catch {
      toast.error("Erro ao excluir visita.")
    }
  }

  const visitasFiltradas = useMemo(() => {
    if (filtroStatus === "todas") return visitas
    return visitas.filter((v) => v.status === filtroStatus)
  }, [visitas, filtroStatus])

  const contadores = useMemo(() => {
    let agendadas = 0
    let realizadas = 0
    let canceladas = 0
    let hoje = 0
    for (const v of visitas) {
      if (v.status === "agendada") agendadas++
      else if (v.status === "realizada") realizadas++
      else if (v.status === "cancelada") canceladas++
      if (v.data === hojeIso && v.status === "agendada") hoje++
    }
    return { total: visitas.length, agendadas, realizadas, canceladas, hoje }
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

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-7xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-primary" />
            Visitas Técnicas
          </h1>
          <p className="text-sm text-muted-foreground">
            Veja o que está marcado na semana e o endereço de cada visita.
          </p>
        </div>

        <Button onClick={() => abrirNovaVisita()} className="gap-2 cursor-pointer">
          <Plus className="h-4 w-4" />
          Marcar Visita
        </Button>
      </div>

      {/* Navegação da semana e filtros */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 cursor-pointer"
            onClick={() => setSemanaInicio((prev) => somarDiasData(prev, -7))}
            title="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDataIrPara(inicioIso)
              setModalSemanaAberto(true)
            }}
            className="h-8 gap-2 font-semibold cursor-pointer"
            title="Clique para escolher uma data ou semana"
          >
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>
              {formatarDiaCurto(diasDaSemana[0])} – {formatarDiaCurto(diasDaSemana[6])}/{diasDaSemana[6].getFullYear()}
            </span>
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 cursor-pointer"
            onClick={() => setSemanaInicio((prev) => somarDiasData(prev, 7))}
            title="Próxima semana"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSemanaInicio(inicioDaSemana(new Date()))}
            className="h-8 text-xs cursor-pointer"
          >
            Hoje
          </Button>

          {contadores.hoje > 0 && (
            <Badge className="bg-primary/15 text-primary border-primary/30">
              {contadores.hoje} hoje
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
              variant={filtroStatus === f.id ? "default" : "ghost"}
              size="sm"
              onClick={() => setFiltroStatus(f.id)}
              className="h-8 text-xs cursor-pointer"
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Grade semanal */}
      {carregando ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          Carregando agendamentos da semana...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {diasDaSemana.map((dia) => {
            const iso = paraIsoLocal(dia)
            const ehHoje = iso === hojeIso
            const lista = visitasPorDia.get(iso) ?? []
            const nomeDia = DIAS_SEMANA[dia.getDay()]

            return (
              <div
                key={iso}
                className={cn(
                  "rounded-xl border bg-card flex flex-col",
                  ehHoje && "border-primary/60 ring-1 ring-primary/20"
                )}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30 rounded-t-xl">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{nomeDia}</span>
                    <span className="text-xs text-muted-foreground">{formatarDiaCurto(dia)}</span>
                    {ehHoje && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary text-primary">
                        Hoje
                      </Badge>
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

                <div className="p-3 space-y-3 flex-1">
                  {lista.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Nenhuma visita marcada.
                    </p>
                  ) : (
                    lista.map((v) => {
                      const st = STATUS_CONFIG[v.status]
                      const zapUrl = v.clienteTelefone
                        ? linkWhatsapp(
                            v.clienteTelefone,
                            `Olá, ${v.clienteNome.split(" ")[0]}! Tudo bem? Confirmando nossa visita técnica no dia ${v.data.split("-").reverse().join("/")} às ${v.horario}.`
                          )
                        : null

                      return (
                        <div
                          key={v.id}
                          className={cn(
                            "rounded-lg border p-3 space-y-2.5 bg-background/60",
                            v.status === "cancelada" && "opacity-60"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-semibold text-sm">
                              <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span>{v.horario}</span>
                            </div>
                            <Badge variant="outline" className={cn("text-[10px] font-semibold", st.badgeClass)}>
                              {st.label}
                            </Badge>
                          </div>

                          <div>
                            <p className="font-semibold text-sm leading-snug">{v.clienteNome}</p>
                            {v.clienteTelefone && (
                              <p className="text-xs text-muted-foreground">{v.clienteTelefone}</p>
                            )}
                          </div>

                          <div className="rounded-md bg-muted/40 p-2 space-y-1.5">
                            <div className="flex items-start gap-1.5 text-xs">
                              <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                              <span className="leading-snug break-words">{v.endereco}</span>
                            </div>
                            <a
                              href={linkGoogleMaps(v.endereco)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                            >
                              Abrir no Maps
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>

                          {v.responsavel && (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <User className="h-3.5 w-3.5 shrink-0" />
                              <span>Responsável: {v.responsavel}</span>
                            </div>
                          )}

                          {v.observacoes && (
                            <p className="text-xs text-muted-foreground border-l-2 border-border pl-2">
                              {v.observacoes}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t">
                            {zapUrl && (
                              <a
                                href={zapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25"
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
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Realizada
                                </button>
                                <button
                                  type="button"
                                  onClick={() => alterarStatus(v, "cancelada")}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                                >
                                  <XCircle className="h-3 w-3" />
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => alterarStatus(v, "agendada")}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium bg-muted hover:bg-muted/80 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Reabrir
                              </button>
                            )}

                            <div className="ml-auto flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => abrirEdicao(v)}
                                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                                title="Editar visita"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => excluirVisita(v)}
                                className="p-1 rounded hover:bg-rose-500/15 text-muted-foreground hover:text-rose-500 cursor-pointer"
                                title="Excluir visita"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de criação / edição */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar Visita Técnica" : "Marcar Visita Técnica"}</DialogTitle>
            <DialogDescription>
              Informe o cliente, o horário e o endereço de onde ir.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarVisita} className="space-y-4">
            <div className="space-y-1.5 relative">
              <Label>Cliente cadastrado (opcional)</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setListaClientesAberta((prev) => !prev)}
                  className="w-full justify-between font-normal cursor-pointer"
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="visita-data">Data *</Label>
                <Input
                  id="visita-data"
                  type="date"
                  value={form.data}
                  onChange={(e) => setForm((p) => ({ ...p, data: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="visita-hora">Horário *</Label>
                <Input
                  id="visita-hora"
                  type="time"
                  value={form.horario}
                  onChange={(e) => setForm((p) => ({ ...p, horario: e.target.value }))}
                  required
                />
              </div>
            </div>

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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
                className="cursor-pointer"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando} className="cursor-pointer">
                {salvando ? "Salvando..." : editandoId ? "Salvar alterações" : "Marcar Visita"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal para escolher semana / data */}
      <Dialog open={modalSemanaAberto} onOpenChange={setModalSemanaAberto}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Ir para semana</DialogTitle>
            <DialogDescription>
              Escolha qualquer data para abrir a semana dela na agenda.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ir-para-data">Data</Label>
              <Input
                id="ir-para-data"
                type="date"
                value={dataIrPara}
                onChange={(e) => setDataIrPara(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  setSemanaInicio(inicioDaSemana(new Date()))
                  setModalSemanaAberto(false)
                }}
              >
                Esta semana
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  setSemanaInicio(somarDiasData(inicioDaSemana(new Date()), 7))
                  setModalSemanaAberto(false)
                }}
              >
                Próxima semana
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  setSemanaInicio(somarDiasData(inicioDaSemana(new Date()), 14))
                  setModalSemanaAberto(false)
                }}
              >
                Daqui 2 semanas
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalSemanaAberto(false)}
              className="cursor-pointer"
            >
              Fechar
            </Button>
            <Button
              type="button"
              onClick={() => irParaDataSemana(dataIrPara)}
              className="cursor-pointer"
            >
              Abrir semana
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
