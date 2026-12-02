"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  LifeBuoy,
  Copy,
  Check,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Settings2,
  RefreshCw,
  ShieldCheck,
  Undo2,
  Clock,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatarMoeda } from "@/lib/format"
import {
  CONFIG_MENSALIDADE_PADRAO,
  formatarDataCURTA,
  hojeISOBrasil,
  resumirMensalidades,
  statusMensalidade,
  type ConfigMensalidadeSistema,
  type MensalidadeSistemaItem,
  type StatusMensalidadeSistema,
} from "@/lib/mensalidade-sistema"

const ESTILO_STATUS: Record<
  StatusMensalidadeSistema,
  { label: string; className: string }
> = {
  pago: {
    label: "PAGO",
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  atrasado: {
    label: "EM ABERTO",
    className:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  vence_hoje: {
    label: "VENCE HOJE",
    className:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  a_vencer: {
    label: "A VENCER",
    className: "bg-muted text-muted-foreground border-border",
  },
}

export default function SuporteMensalidadePage() {
  const [config, setConfig] = useState<ConfigMensalidadeSistema>(CONFIG_MENSALIDADE_PADRAO)
  const [mensalidades, setMensalidades] = useState<MensalidadeSistemaItem[]>([])
  const [podeGerenciar, setPodeGerenciar] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [pixCopiado, setPixCopiado] = useState(false)

  // Baixa inline (apenas para o prestador)
  const [baixandoId, setBaixandoId] = useState<string | null>(null)
  const [dataBaixa, setDataBaixa] = useState(hojeISOBrasil())
  const [formaBaixa, setFormaBaixa] = useState("PIX")
  const [obsBaixa, setObsBaixa] = useState("")

  // Modal de configurações (apenas para o prestador)
  const [modalConfigAberto, setModalConfigAberto] = useState(false)
  const [formValor, setFormValor] = useState("500")
  const [formDia, setFormDia] = useState("20")
  const [formChavePix, setFormChavePix] = useState(CONFIG_MENSALIDADE_PADRAO.chavePix)
  const [formFavorecido, setFormFavorecido] = useState(CONFIG_MENSALIDADE_PADRAO.favorecido)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await fetch("/api/sistema/mensalidade", { cache: "no-store" })
      if (!res.ok) throw new Error("Não foi possível carregar os dados de mensalidade.")
      const data = await res.json()
      setConfig(data.config || CONFIG_MENSALIDADE_PADRAO)
      setMensalidades(data.mensalidades || [])
      setPodeGerenciar(Boolean(data.podeGerenciar))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar mensalidades.")
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const resumo = useMemo(() => resumirMensalidades(mensalidades), [mensalidades])

  async function copiarChavePix() {
    try {
      await navigator.clipboard.writeText(config.chavePix)
      setPixCopiado(true)
      toast.success("Chave PIX copiada!")
      setTimeout(() => setPixCopiado(false), 2500)
    } catch {
      toast.error("Não foi possível copiar automaticamente.")
    }
  }

  function abrirBaixa(item: MensalidadeSistemaItem) {
    setBaixandoId(item.id)
    setDataBaixa(hojeISOBrasil())
    setFormaBaixa("PIX")
    setObsBaixa("")
  }

  async function confirmarBaixa(id: string) {
    setSalvando(true)
    try {
      const res = await fetch("/api/sistema/mensalidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pagar",
          id,
          pagoEm: dataBaixa,
          formaPagamento: formaBaixa,
          observacao: obsBaixa,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao dar baixa.")
      setMensalidades(data.mensalidades || [])
      setBaixandoId(null)
      toast.success("Mensalidade marcada como paga!")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar pagamento.")
    } finally {
      setSalvando(false)
    }
  }

  async function desfazerBaixa(id: string) {
    setSalvando(true)
    try {
      const res = await fetch("/api/sistema/mensalidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "desfazer", id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao desfazer baixa.")
      setMensalidades(data.mensalidades || [])
      toast.success("Baixa desfeita.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao desfazer baixa.")
    } finally {
      setSalvando(false)
    }
  }

  function abrirModalConfig() {
    setFormValor(String(config.valorMensal))
    setFormDia(String(config.diaVencimento))
    setFormChavePix(config.chavePix)
    setFormFavorecido(config.favorecido)
    setModalConfigAberto(true)
  }

  async function salvarConfiguracao() {
    setSalvando(true)
    try {
      const res = await fetch("/api/sistema/mensalidade", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valorMensal: Number(String(formValor).replace(",", ".")) || 500,
          diaVencimento: Number(formDia) || 20,
          chavePix: formChavePix,
          favorecido: formFavorecido,
          prestadorNome: config.prestadorNome,
          atualizarEmAberto: true,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Erro ao salvar configuração.")
      setConfig(data.config)
      setMensalidades(data.mensalidades || [])
      setModalConfigAberto(false)
      toast.success("Configuração da mensalidade atualizada!")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <LifeBuoy className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
                Suporte & Mensalidade
              </h1>
              {!carregando && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
                    resumo.emDia
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                  }`}
                >
                  {resumo.emDia ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Em dia
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5" />
                      {resumo.qtdVencidas} pendente{resumo.qtdVencidas > 1 ? "s" : ""}
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Mensalidade recorrente do sistema ({config.prestadorNome}) — vencimento todo dia {config.diaVencimento}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregar}
            disabled={carregando}
            className="gap-1.5 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${carregando ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          {podeGerenciar && (
            <Button
              variant="outline"
              size="sm"
              onClick={abrirModalConfig}
              className="gap-1.5 text-xs font-bold border-primary/40 text-primary hover:bg-primary/10"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Configurar
            </Button>
          )}
        </div>
      </div>

      {/* 4 Cards KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
              Mensalidade
            </span>
            <span className="text-2xl font-black text-foreground mt-0.5 block">
              {formatarMoeda(config.valorMensal)}
            </span>
            <span className="text-[11px] text-muted-foreground font-medium mt-0.5 block">
              Recorrente todo dia {config.diaVencimento}
            </span>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
            <CreditCard className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
              Próximo Vencimento
            </span>
            <span className="text-2xl font-black text-foreground mt-0.5 block">
              {resumo.proximo ? formatarDataCURTA(resumo.proximo.vencimento) : "—"}
            </span>
            <span className="text-[11px] text-muted-foreground font-medium mt-0.5 block truncate max-w-[180px]">
              {resumo.proximo
                ? `${formatarMoeda(resumo.proximo.valor)}`
                : "Tudo quitado"}
            </span>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
            <CalendarClock className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/10 p-4 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">
              Já Pago
            </span>
            <span className="text-2xl font-black text-emerald-950 dark:text-emerald-100 mt-0.5 block">
              {formatarMoeda(resumo.totalPago)}
            </span>
            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 font-medium mt-0.5 block">
              {resumo.qtdPagas} {resumo.qtdPagas === 1 ? "mês quitado" : "meses quitados"}
            </span>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-xs flex items-center justify-between ${
            resumo.totalVencido > 0
              ? "border-amber-500/50 bg-amber-500/10"
              : "border-border bg-card"
          }`}
        >
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
              Em Aberto (Vencido)
            </span>
            <span
              className={`text-2xl font-black mt-0.5 block ${
                resumo.totalVencido > 0
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-foreground"
              }`}
            >
              {formatarMoeda(resumo.totalVencido)}
            </span>
            <span className="text-[11px] text-muted-foreground font-medium mt-0.5 block">
              {resumo.totalVencido > 0
                ? `${resumo.qtdVencidas} cobrança${resumo.qtdVencidas > 1 ? "s" : ""} aguardando pagamento`
                : "Nenhuma pendência"}
            </span>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Card da Chave PIX */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground block">
            Chave PIX para Pagamento da Mensalidade
          </span>
          <p className="font-mono text-sm sm:text-base font-black text-foreground mt-1 break-all select-all">
            {config.chavePix}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Favorecido: <strong className="text-foreground">{config.favorecido}</strong> • {config.prestadorNome}
          </p>
        </div>

        <Button
          type="button"
          onClick={copiarChavePix}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 shrink-0 shadow-xs"
        >
          {pixCopiado ? (
            <>
              <Check className="h-4 w-4" />
              Chave PIX copiada!
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copiar Chave PIX
            </>
          )}
        </Button>
      </div>

      {/* Aviso de controle */}
      <div className="rounded-xl border border-border/80 bg-muted/40 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2.5">
        <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
        <span>
          Cronograma recorrente de {mensalidades.length} mensalidades (fechamento todo dia{" "}
          <strong className="text-foreground">{config.diaVencimento}</strong>). Este registro é informativo e de controle — não substitui o comprovante bancário.
          {!podeGerenciar &&
            " Somente o prestador realiza a baixa das mensalidades após a confirmação do pagamento."}
        </span>
      </div>

      {/* Tabela de Mensalidades */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="py-3 px-4">Mensalidade</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4">Valor</th>
                <th className="py-3 px-4">Situação</th>
                <th className="py-3 px-4">Pago em</th>
                <th className="py-3 px-4">Forma</th>
                {podeGerenciar && <th className="py-3 px-4 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {carregando ? (
                <tr>
                  <td
                    colSpan={podeGerenciar ? 7 : 6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-primary" />
                    Carregando mensalidades...
                  </td>
                </tr>
              ) : mensalidades.length === 0 ? (
                <tr>
                  <td
                    colSpan={podeGerenciar ? 7 : 6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    Nenhuma mensalidade registrada.
                  </td>
                </tr>
              ) : (
                mensalidades.map((item) => {
                  const st = statusMensalidade(item)
                  const meta = ESTILO_STATUS[st]
                  return (
                    <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-bold text-foreground block">{item.label}</span>
                        {item.observacao && (
                          <span className="text-[11px] text-muted-foreground block mt-0.5">
                            {item.observacao}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-foreground">
                        {formatarDataCURTA(item.vencimento)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-foreground">
                        {formatarMoeda(item.valor)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wide ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                        {formatarDataCURTA(item.pagoEm)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">
                        {item.formaPagamento || "—"}
                      </td>

                      {podeGerenciar && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {item.pagoEm ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={salvando}
                              onClick={() => desfazerBaixa(item.id)}
                              className="h-7 text-[11px] font-bold gap-1"
                            >
                              <Undo2 className="h-3 w-3" />
                              Desfazer
                            </Button>
                          ) : baixandoId === item.id ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Input
                                type="date"
                                value={dataBaixa}
                                onChange={(e) => setDataBaixa(e.target.value)}
                                className="h-7 w-32 text-[11px]"
                              />
                              <Input
                                value={formaBaixa}
                                onChange={(e) => setFormaBaixa(e.target.value)}
                                placeholder="Forma"
                                className="h-7 w-20 text-[11px]"
                              />
                              <Input
                                value={obsBaixa}
                                onChange={(e) => setObsBaixa(e.target.value)}
                                placeholder="Obs."
                                className="h-7 w-28 text-[11px]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                disabled={salvando}
                                onClick={() => confirmarBaixa(item.id)}
                                className="h-7 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                Confirmar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setBaixandoId(null)}
                                className="h-7 text-[11px]"
                              >
                                Cancelar
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={salvando}
                              onClick={() => abrirBaixa(item)}
                              className="h-7 text-[11px] font-bold border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                            >
                              Dar baixa
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Configurações (somente prestador) */}
      <Dialog open={modalConfigAberto} onOpenChange={setModalConfigAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black">
              Configurar Mensalidade Recorrente
            </DialogTitle>
            <DialogDescription className="text-xs">
              Altera o valor, dia de vencimento e chave PIX das cobranças ainda em aberto. As baixas já registradas são preservadas.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="font-bold text-foreground">Valor Mensal (R$):</span>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  value={formValor}
                  onChange={(e) => setFormValor(e.target.value)}
                  className="h-9 text-sm font-black"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-bold text-foreground">Dia de Vencimento:</span>
                <Input
                  type="number"
                  min="1"
                  max="28"
                  value={formDia}
                  onChange={(e) => setFormDia(e.target.value)}
                  className="h-9 text-sm font-black"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-bold text-foreground">Chave PIX:</span>
              <Input
                value={formChavePix}
                onChange={(e) => setFormChavePix(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-bold text-foreground">Favorecido:</span>
              <Input
                value={formFavorecido}
                onChange={(e) => setFormFavorecido(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModalConfigAberto(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={salvando}
              onClick={salvarConfiguracao}
              className="bg-primary text-primary-foreground font-bold"
            >
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
