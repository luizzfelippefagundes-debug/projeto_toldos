"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useData } from "@/context/data-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Factory,
  FilePlus2,
  FileText,
  MapPin,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { resumirFinanceiro } from "@/lib/financeiro"
import { pedidoRapidoEstaAtrasado } from "@/lib/pedidos-rapidos"
import { usePapelAtivo } from "@/context/papel-ativo-context"
import { formatarMoeda } from "@/lib/format"
import { useAlertas } from "@/hooks/use-alertas"
import type { VisitaTecnica } from "@/lib/types"

const MESES_CURTOS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
]

function paraIsoLocal(d: Date): string {
  const ano = d.getFullYear()
  const mes = String(d.getMonth() + 1).padStart(2, "0")
  const dia = String(d.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

export default function DashboardPage() {
  const {
    materiais,
    servicos,
    orcamentos,
    clientes,
    pedidosRapidos,
    produtosRapidos,
    lancamentos,
  } = useData()
  const { papel } = usePapelAtivo()
  const { alertas, total: totalAlertas } = useAlertas()

  const passos = [
    { label: "Cadastrar materiais", feito: materiais.length > 0 },
    { label: "Cadastrar mão de obra", feito: servicos.length > 0 },
    { label: "Fazer o primeiro orçamento", feito: orcamentos.length > 0 },
  ]
  const concluidos = passos.filter((p) => p.feito).length
  const progresso = Math.round((concluidos / passos.length) * 100)

  const [hoje, setHoje] = useState<Date | null>(null)
  const [saudacao, setSaudacao] = useState("Olá")
  const [visitasHoje, setVisitasHoje] = useState<VisitaTecnica[]>([])
  const [periodoMeses, setPeriodoMeses] = useState<3 | 6 | 12>(6)
  const [incluirPendentesGrafico, setIncluirPendentesGrafico] = useState(false)
  const [mesAtivoChave, setMesAtivoChave] = useState<string | null>(null)

  useEffect(() => {
    const agora = new Date()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHoje(agora)
    const hora = agora.getHours()
    setSaudacao(hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite")

    const iso = paraIsoLocal(agora)
    fetch(`/api/visitas?inicio=${iso}&fim=${iso}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((dados) => {
        if (Array.isArray(dados)) {
          setVisitasHoje(dados.filter((v: VisitaTecnica) => v.status === "agendada"))
        }
      })
      .catch(() => {})
  }, [])

  const abertos = useMemo(
    () => orcamentos.filter((o) => o.status === "aberto"),
    [orcamentos]
  )
  const totalAbertosValor = useMemo(
    () => abertos.reduce((acc, o) => acc + (o.totalFechado || 0), 0),
    [abertos]
  )

  const estoqueBaixo = useMemo(
    () => materiais.filter((m) => m.quantidadeEstoque < m.estoqueMinimo).length,
    [materiais]
  )

  const fechadosNoMes = useMemo(() => {
    if (!hoje) return 0
    return orcamentos.filter(
      (o) =>
        o.status === "fechado" &&
        o.fechadoEm &&
        new Date(o.fechadoEm).getMonth() === hoje.getMonth() &&
        new Date(o.fechadoEm).getFullYear() === hoje.getFullYear()
    ).length
  }, [orcamentos, hoje])

  const resumoFinanceiro = useMemo(
    () => resumirFinanceiro(lancamentos, hoje ?? new Date(0)),
    [lancamentos, hoje]
  )

  const recebidoNoMes = useMemo(() => {
    if (!hoje) return 0
    const mesAtual = hoje.getMonth()
    const anoAtual = hoje.getFullYear()
    return lancamentos
      .filter((l) => {
        if (l.tipo !== "receita" || l.status !== "pago") return false
        const ref = l.pagoEm || l.vencimento
        if (!ref) return false
        const d = new Date(ref)
        return d.getMonth() === mesAtual && d.getFullYear() === anoAtual
      })
      .reduce((acc, l) => acc + (Number(l.valor) || 0), 0)
  }, [lancamentos, hoje])

  // Dados dinâmicos dos últimos N meses (Receitas vs Despesas)
  const fluxoMeses = useMemo(() => {
    if (!hoje) return []
    const meses: {
      chave: string
      label: string
      labelCompleto: string
      receitas: number
      despesas: number
    }[] = []

    for (let i = periodoMeses - 1; i >= 0; i--) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)
      const ano = d.getFullYear()
      const mes = d.getMonth()
      meses.push({
        chave: `${ano}-${mes}`,
        label: MESES_CURTOS[mes],
        labelCompleto: `${MESES_CURTOS[mes]}/${ano}`,
        receitas: 0,
        despesas: 0,
      })
    }

    const mapa = new Map(meses.map((m) => [m.chave, m]))
    for (const l of lancamentos) {
      if (l.pessoal) continue
      if (!incluirPendentesGrafico && l.status !== "pago") continue
      const ref = l.status === "pago" ? l.pagoEm || l.vencimento : l.vencimento
      if (!ref) continue
      const d = new Date(ref)
      const alvo = mapa.get(`${d.getFullYear()}-${d.getMonth()}`)
      if (!alvo) continue
      if (l.tipo === "receita") alvo.receitas += Number(l.valor) || 0
      else if (l.tipo === "despesa") alvo.despesas += Number(l.valor) || 0
    }
    return meses
  }, [lancamentos, hoje, periodoMeses, incluirPendentesGrafico])

  const maxFluxo = useMemo(() => {
    const maior = fluxoMeses.reduce(
      (acc, m) => Math.max(acc, m.receitas, m.despesas),
      0
    )
    return maior > 0 ? maior : 1
  }, [fluxoMeses])

  const mesSelecionadoInfo = useMemo(() => {
    if (fluxoMeses.length === 0) return null
    if (mesAtivoChave) {
      const achado = fluxoMeses.find((m) => m.chave === mesAtivoChave)
      if (achado) return achado
    }
    return fluxoMeses[fluxoMeses.length - 1]
  }, [fluxoMeses, mesAtivoChave])

  // Produção (pedidos rápidos + OSs de orçamentos)
  const pedidosAtrasados = useMemo(() => {
    if (!hoje) return 0
    return pedidosRapidos.filter((p) => {
      const produto = produtosRapidos.find((prod) => prod.id === p.produtoId)
      return pedidoRapidoEstaAtrasado(p, produto?.prazoDias, hoje)
    }).length
  }, [pedidosRapidos, produtosRapidos, hoje])

  const etapasProducao = useMemo(() => {
    const arte =
      pedidosRapidos.filter((p) => ["aguardando", "aprovado", "arte", "ag_confirmacao"].includes(p.status)).length +
      orcamentos.filter((o) => o.status === "fechado" && ["aguardando", "arte", "ag_confirmacao"].includes(o.statusProducao || "")).length

    const impressao =
      pedidosRapidos.filter((p) => p.status === "impressao").length +
      orcamentos.filter((o) => o.status === "fechado" && o.statusProducao === "impressao").length

    const acabamento =
      pedidosRapidos.filter((p) => p.status === "acabamento").length +
      orcamentos.filter((o) => o.status === "fechado" && o.statusProducao === "acabamento").length

    const pronto =
      pedidosRapidos.filter((p) => p.status === "pronto").length +
      orcamentos.filter((o) => o.status === "fechado" && o.statusProducao === "pronto").length

    const total = arte + impressao + acabamento + pronto
    return { arte, impressao, acabamento, pronto, total }
  }, [pedidosRapidos, orcamentos])

  const ultimosOrcamentos = useMemo(() => {
    return [...orcamentos]
      .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime())
      .slice(0, 5)
  }, [orcamentos])

  const tituloDashboard =
    papel === "producao"
      ? "Painel da produção"
      : papel === "financeiro"
        ? "Painel financeiro"
        : saudacao

  const destinoAcao =
    papel === "producao"
      ? { href: "/producao", label: "Produção", Icon: Factory }
      : papel === "financeiro"
        ? { href: "/financeiro", label: "Financeiro", Icon: Wallet }
        : { href: "/orcamentos/novo", label: "Novo Orçamento", Icon: FilePlus2 }

  const dataFormatada = hoje
    ? hoje.toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : ""

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-7xl mx-auto">
      {/* Cabeçalho limpo */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tituloDashboard}</h1>
          <p className="text-sm text-muted-foreground capitalize mt-0.5">
            {dataFormatada || "Visão geral da operação"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/alertas" />}
            className={cn(
              "gap-2 h-9",
              totalAlertas > 0 && "border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            )}
          >
            <Bell className="h-4 w-4" />
            <span>
              {totalAlertas > 0 ? `${totalAlertas} alerta${totalAlertas > 1 ? "s" : ""}` : "Alertas"}
            </span>
          </Button>

          <Button
            size="sm"
            nativeButton={false}
            render={<Link href={destinoAcao.href} />}
            className="gap-2 h-9 font-semibold"
          >
            <destinoAcao.Icon className="h-4 w-4" />
            <span>{destinoAcao.label}</span>
          </Button>
        </div>
      </div>

      {/* Primeiros passos (só aparece se ainda não concluiu) */}
      {concluidos < passos.length && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold">
              Primeiros passos ({concluidos}/{passos.length})
            </CardTitle>
            <span className="text-xs font-bold text-primary">{progresso}%</span>
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress value={progresso} className="h-2" />
            <div className="flex flex-wrap gap-3">
              {passos.map((p) => (
                <div key={p.label} className="flex items-center gap-1.5 text-xs">
                  <span
                    className={cn(
                      "inline-flex h-4 w-4 items-center justify-center rounded-full",
                      p.feito ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {p.feito && <Check className="h-3 w-3" />}
                  </span>
                  <span className={p.feito ? "line-through text-muted-foreground" : "font-medium"}>
                    {p.label}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4 KPIs principais */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link href="/financeiro" className="block group">
          <Card className="h-full transition-colors group-hover:border-emerald-500/40">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Recebido no Mês</span>
                <span className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-500">
                {formatarMoeda(recebidoNoMes)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {fechadosNoMes} orçamento{fechadosNoMes === 1 ? "" : "s"} fechado{fechadosNoMes === 1 ? "" : "s"} no mês
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/financeiro" className="block group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">A Receber</span>
                <span className="h-8 w-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tracking-tight">
                {formatarMoeda(resumoFinanceiro.aReceber)}
              </p>
              <p
                className={cn(
                  "text-[11px] font-medium",
                  resumoFinanceiro.vencidoAReceber > 0
                    ? "text-rose-500"
                    : "text-muted-foreground"
                )}
              >
                {resumoFinanceiro.vencidoAReceber > 0
                  ? `${formatarMoeda(resumoFinanceiro.vencidoAReceber)} vencido`
                  : "em dia"}
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/retornos" className="block group">
          <Card className="h-full transition-colors group-hover:border-amber-500/40">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Propostas Abertas</span>
                <span className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tracking-tight">{abertos.length}</p>
              <p className="text-[11px] text-muted-foreground">
                {formatarMoeda(totalAbertosValor)} em negociação
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/producao" className="block group">
          <Card className="h-full transition-colors group-hover:border-purple-500/40">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Na Produção</span>
                <span className="h-8 w-8 rounded-lg bg-purple-500/15 text-purple-500 flex items-center justify-center">
                  <Factory className="h-4 w-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tracking-tight">
                {etapasProducao.total}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {etapasProducao.pronto} pronto{etapasProducao.pronto === 1 ? "" : "s"}
                {pedidosAtrasados > 0 && (
                  <span className="text-rose-500 font-semibold"> · {pedidosAtrasados} atrasado(s)</span>
                )}
                {estoqueBaixo > 0 && (
                  <span className="text-amber-500 font-semibold"> · {estoqueBaixo} estoque baixo</span>
                )}
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Linha do meio: Gráfico 6 meses + Operação Hoje */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Gráfico dinâmico Entradas x Saídas */}
        <Card className="lg:col-span-7 flex flex-col">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold">
                  Entradas vs Saídas ({periodoMeses} meses)
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Passe o mouse ou toque em um mês para ver o saldo detalhado
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
                  {([3, 6, 12] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPeriodoMeses(n)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                        periodoMeses === n
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {n}M
                    </button>
                  ))}
                </div>

                <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setIncluirPendentesGrafico(false)}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      !incluirPendentesGrafico
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Pagos
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncluirPendentesGrafico(true)}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                      incluirPendentesGrafico
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Previsto
                  </button>
                </div>
              </div>
            </div>

            {mesSelecionadoInfo && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border bg-muted/30 px-3 py-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Entradas · {mesSelecionadoInfo.labelCompleto}
                  </span>
                  <span className="font-bold text-emerald-500 tabular-nums">
                    {formatarMoeda(mesSelecionadoInfo.receitas)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Saídas · {mesSelecionadoInfo.labelCompleto}
                  </span>
                  <span className="font-bold text-rose-500 tabular-nums">
                    {formatarMoeda(mesSelecionadoInfo.despesas)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                    Saldo do mês
                  </span>
                  {(() => {
                    const saldo = mesSelecionadoInfo.receitas - mesSelecionadoInfo.despesas
                    return (
                      <span
                        className={cn(
                          "font-bold tabular-nums",
                          saldo >= 0 ? "text-emerald-500" : "text-rose-500"
                        )}
                      >
                        {saldo >= 0 ? "+" : ""}
                        {formatarMoeda(saldo)}
                      </span>
                    )
                  })()}
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-2 flex-1 flex flex-col justify-end">
            {fluxoMeses.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-muted-foreground">
                Carregando gráfico...
              </div>
            ) : (
              <div className="relative">
                {/* Linhas de grade sutis */}
                <div className="pointer-events-none absolute inset-x-0 top-2 bottom-9 flex flex-col justify-between">
                  <div className="border-t border-dashed border-border/50" />
                  <div className="border-t border-dashed border-border/40" />
                  <div className="border-t border-border/60" />
                </div>

                <div className="relative h-52 flex items-end justify-between gap-1.5 sm:gap-3 pt-2">
                  {fluxoMeses.map((m) => {
                    const hRec = Math.max(4, Math.round((m.receitas / maxFluxo) * 100))
                    const hDesp = Math.max(4, Math.round((m.despesas / maxFluxo) * 100))
                    const ativo = mesSelecionadoInfo?.chave === m.chave
                    return (
                      <button
                        key={m.chave}
                        type="button"
                        onMouseEnter={() => setMesAtivoChave(m.chave)}
                        onClick={() => setMesAtivoChave(m.chave)}
                        className={cn(
                          "flex-1 flex flex-col items-center gap-2 h-full rounded-lg px-0.5 py-1 transition-colors cursor-pointer",
                          ativo ? "bg-muted/45" : "hover:bg-muted/25"
                        )}
                      >
                        <div className="flex-1 w-full flex items-end justify-center gap-1">
                          <div
                            className={cn(
                              "rounded-t-md bg-emerald-500 transition-all duration-300",
                              periodoMeses === 12 ? "w-2 sm:w-3.5" : "w-3.5 sm:w-5",
                              ativo ? "opacity-100" : "opacity-80"
                            )}
                            style={{ height: `${m.receitas > 0 ? hRec : 3}%` }}
                          />
                          <div
                            className={cn(
                              "rounded-t-md bg-rose-500 transition-all duration-300",
                              periodoMeses === 12 ? "w-2 sm:w-3.5" : "w-3.5 sm:w-5",
                              ativo ? "opacity-95" : "opacity-75"
                            )}
                            style={{ height: `${m.despesas > 0 ? hDesp : 3}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            "text-[11px] font-semibold",
                            ativo ? "text-foreground" : "text-muted-foreground"
                          )}
                        >
                          {m.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Operação Hoje: Produção + Visitas */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold">Fila de Produção</CardTitle>
              <Link
                href="/producao"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Abrir <ArrowRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                { label: "Aguardando / Arte", qtd: etapasProducao.arte, cor: "bg-amber-500" },
                { label: "Impressão / Serralheria", qtd: etapasProducao.impressao, cor: "bg-blue-500" },
                { label: "Acabamento", qtd: etapasProducao.acabamento, cor: "bg-purple-500" },
                { label: "Pronto p/ Entrega", qtd: etapasProducao.pronto, cor: "bg-emerald-500" },
              ].map((etapa) => {
                const pct =
                  etapasProducao.total > 0
                    ? Math.round((etapa.qtd / etapasProducao.total) * 100)
                    : 0
                return (
                  <div key={etapa.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground font-medium">{etapa.label}</span>
                      <span className="font-bold">{etapa.qtd}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all", etapa.cor)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" />
                Visitas Técnicas Hoje
              </CardTitle>
              <Link
                href="/visitas"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
              >
                Agenda <ArrowRight className="h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent>
              {visitasHoje.length === 0 ? (
                <p className="text-xs text-muted-foreground py-1">
                  Nenhuma visita técnica agendada para hoje.
                </p>
              ) : (
                <div className="space-y-2">
                  {visitasHoje.slice(0, 2).map((v) => (
                    <div
                      key={v.id}
                      className="rounded-lg border bg-muted/30 px-3 py-2 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{v.clienteNome}</p>
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-rose-500 shrink-0" />
                          {v.endereco}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px] gap-1">
                        <Clock className="h-2.5 w-2.5" />
                        {v.horario}
                      </Badge>
                    </div>
                  ))}
                  {visitasHoje.length > 2 && (
                    <p className="text-[11px] text-muted-foreground">
                      + {visitasHoje.length - 2} outra(s) hoje
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Linha inferior: Últimos Orçamentos + Resumo de Alertas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">Últimos Orçamentos</CardTitle>
            <Link
              href="/orcamentos"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              Ver todos <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {ultimosOrcamentos.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Nenhum orçamento lançado ainda.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {ultimosOrcamentos.map((o) => {
                  const cli = clientes.find((c) => c.id === o.clienteId)
                  const badgeVariant =
                    o.status === "fechado"
                      ? "default"
                      : o.status === "cancelado"
                        ? "destructive"
                        : "secondary"
                  return (
                    <Link
                      key={o.id}
                      href={`/orcamentos/${o.id}/orcamento`}
                      className="py-2.5 flex items-center justify-between gap-3 hover:bg-muted/30 px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold">#{o.numero}</span>
                          <span className="text-sm font-medium truncate">
                            {cli?.nome ?? "Cliente"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {o.totalFechado ? (
                          <span className="text-xs font-bold tabular-nums">
                            {formatarMoeda(o.totalFechado)}
                          </span>
                        ) : null}
                        <Badge variant={badgeVariant} className="text-[10px] capitalize">
                          {o.status}
                        </Badge>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Alertas Prioritários
            </CardTitle>
            <Link
              href="/alertas"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              Ver todos ({totalAlertas}) <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {alertas.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Tudo tranquilo — nenhum alerta pendente.
              </p>
            ) : (
              <div className="space-y-2">
                {alertas.slice(0, 4).map((alerta) => (
                  <Link
                    key={alerta.id}
                    href={alerta.href}
                    className="block rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs font-medium hover:bg-muted/50 transition-colors truncate"
                  >
                    {alerta.texto}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
