"use client"

import { useMemo, useState } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { formatarData, formatarMoeda } from "@/lib/format"
import { estaLancamentoVencido } from "@/lib/financeiro"
import {
  agruparFinanceiro,
  infoParcela,
  type BlocoMes,
  type ItemMes,
} from "@/lib/financeiro-agrupamento"
import type { Cliente, LancamentoFinanceiro } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  User,
  Wallet,
} from "lucide-react"

const rotuloFormaPagamento: Record<string, string> = {
  boleto: "Boleto",
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao: "Cartão",
  transferencia: "Transferência",
}

const CHAVE_VENCIDOS = "__vencidos"
const CHAVE_DISTANTES = "__distantes"
const CHAVE_ANTERIORES = "__anteriores"

/** Nome sem o "(3/39)" no fim, que só cortava a descrição na tela. */
function nomeVisivel(lancamento: LancamentoFinanceiro): string {
  return infoParcela(lancamento.descricao)?.nome ?? lancamento.descricao
}

function SeloParcela({ lancamento }: { lancamento: LancamentoFinanceiro }) {
  const info = infoParcela(lancamento.descricao)
  if (!info) return null
  return (
    <Badge
      variant="outline"
      className="px-1.5 py-0 text-[10px] font-semibold shrink-0 tabular-nums"
      title={
        info.total
          ? `Parcela ${info.numero} de ${info.total} — faltam ${info.total - info.numero}`
          : `Parcela ${info.numero}`
      }
    >
      {info.total ? `${info.numero} de ${info.total}` : `nº ${info.numero}`}
    </Badge>
  )
}

function Situacao({
  lancamento,
  hoje,
}: {
  lancamento: LancamentoFinanceiro
  hoje: Date | null
}) {
  const vencido = hoje ? estaLancamentoVencido(lancamento, hoje) : false
  return (
    <Badge
      variant={
        lancamento.status === "pago" ? "secondary" : vencido ? "destructive" : "default"
      }
      className={cn(
        "shrink-0 text-[10px] font-semibold",
        lancamento.status === "pago" &&
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
      )}
    >
      {lancamento.status === "pago" ? "Pago" : vencido ? "Vencido" : "Pendente"}
    </Badge>
  )
}

/** Cabeçalho de um bloco: o resumo fica à mostra mesmo com o bloco fechado. */
function CabecalhoBloco({
  titulo,
  detalhe,
  aberto,
  tom = "neutro",
  direita,
  onToggle,
}: {
  titulo: string
  detalhe?: string
  aberto: boolean
  tom?: "neutro" | "alerta" | "atual"
  direita?: React.ReactNode
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all",
        tom === "alerta" &&
          "border-destructive/40 bg-destructive/10 hover:bg-destructive/15",
        tom === "atual" && "border-primary/40 bg-primary/5 hover:bg-primary/10",
        tom === "neutro" && "border-border/80 bg-muted/40 hover:bg-muted/70"
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {aberto ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        {tom === "alerta" && (
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
        )}
        <span className="min-w-0">
          {/* O nome do mês não encolhe: num celular estreito virava "Dezembro …". */}
          <span
            className={cn(
              "block whitespace-nowrap text-sm font-black tracking-tight",
              tom === "alerta" && "text-destructive"
            )}
          >
            {titulo}
          </span>
          {detalhe && (
            <span className="block truncate text-[11px] text-muted-foreground">
              {detalhe}
            </span>
          )}
        </span>
      </span>
      {direita && <span className="min-w-0 text-right">{direita}</span>}
    </button>
  )
}

function ResumoDoMes({ bloco }: { bloco: BlocoMes }) {
  if (bloco.aReceber === 0 && bloco.aPagar === 0) {
    return (
      <span className="text-[11px] font-semibold text-muted-foreground">
        tudo em dia
      </span>
    )
  }
  // Empilhado no celular, lado a lado a partir do tablet: assim o valor nunca
  // disputa espaço com o nome do mês.
  return (
    <span className="flex flex-col items-end gap-0 whitespace-nowrap text-[11px] font-bold tabular-nums sm:flex-row sm:items-center sm:gap-2.5 sm:text-xs">
      {bloco.aReceber > 0 && (
        <span className="text-emerald-600 dark:text-emerald-400">
          + {formatarMoeda(bloco.aReceber)}
        </span>
      )}
      {bloco.aPagar > 0 && (
        <span className="text-destructive">− {formatarMoeda(bloco.aPagar)}</span>
      )}
    </span>
  )
}

// ---------------------------------------------------------------- celular

function CardLancamento({
  lancamento,
  hoje,
  nomeCliente,
  onSelecionar,
}: {
  lancamento: LancamentoFinanceiro
  hoje: Date | null
  nomeCliente: (id?: string) => string
  onSelecionar: (l: LancamentoFinanceiro) => void
}) {
  const vencido = hoje ? estaLancamentoVencido(lancamento, hoje) : false
  const isReceita = lancamento.tipo === "receita"

  return (
    <button
      onClick={() => onSelecionar(lancamento)}
      className="flex flex-col rounded-2xl border border-border/80 bg-card p-3.5 text-left shadow-2xs transition-all hover:border-primary/40 active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <div
            className={cn(
              "mt-0.5 shrink-0 rounded-lg p-1.5",
              isReceita
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-red-500/10 text-red-600 dark:text-red-400"
            )}
          >
            {isReceita ? (
              <ArrowDownLeft className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold leading-snug break-words text-foreground">
                {nomeVisivel(lancamento)}
              </h3>
              <SeloParcela lancamento={lancamento} />
              {lancamento.pessoal && (
                <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                  Pessoal
                </Badge>
              )}
            </div>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {lancamento.categoria}
            </span>
          </div>
        </div>
        <Situacao lancamento={lancamento} hoje={hoje} />
      </div>

      <div className="mt-3 flex flex-col gap-1.5 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
        {lancamento.clienteId && (
          <div className="flex items-center gap-1.5 truncate">
            <User className="h-3.5 w-3.5 shrink-0 text-primary/70" />
            <span className="truncate">{nomeCliente(lancamento.clienteId)}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary/70" />
            <span
              className={cn(
                vencido && lancamento.status !== "pago" && "font-bold text-destructive"
              )}
            >
              Vence {formatarData(lancamento.vencimento)}
            </span>
          </div>
          {lancamento.formaPagamento && (
            <span className="rounded-md bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {rotuloFormaPagamento[lancamento.formaPagamento] ??
                lancamento.formaPagamento}
            </span>
          )}
        </div>
        {lancamento.status === "pago" && lancamento.pagoEm && (
          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            Baixado em {formatarData(lancamento.pagoEm)}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2">
        <span className="text-xs font-semibold text-muted-foreground">Valor</span>
        <span
          className={cn(
            "text-base font-black tracking-tight tabular-nums",
            isReceita
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-red-600 dark:text-red-400"
          )}
        >
          {isReceita ? "+ " : "− "}
          {formatarMoeda(lancamento.valor)}
        </span>
      </div>
    </button>
  )
}

function CardPagas({
  item,
  aberto,
  onToggle,
  ...resto
}: {
  item: Extract<ItemMes, { tipo: "pagas" }>
  aberto: boolean
  onToggle: () => void
  hoje: Date | null
  nomeCliente: (id?: string) => string
  onSelecionar: (l: LancamentoFinanceiro) => void
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <button
        onClick={onToggle}
        className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-border/80 bg-muted/30 p-3.5 text-left text-sm transition-all hover:bg-muted/50 active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-2">
          {aberto ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="font-semibold text-muted-foreground">
            {item.itens.length} já {item.itens.length === 1 ? "pago" : "pagos"}
          </span>
        </span>
        <span className="shrink-0 font-bold tabular-nums text-muted-foreground">
          {formatarMoeda(item.total)}
        </span>
      </button>
      {aberto &&
        item.itens.map((l) => <CardLancamento key={l.id} lancamento={l} {...resto} />)}
    </div>
  )
}

// ---------------------------------------------------------------- desktop

const COLUNAS = 7

function LinhaLancamento({
  lancamento,
  hoje,
  nomeCliente,
  onSelecionar,
}: {
  lancamento: LancamentoFinanceiro
  hoje: Date | null
  nomeCliente: (id?: string) => string
  onSelecionar: (l: LancamentoFinanceiro) => void
}) {
  const vencido = hoje ? estaLancamentoVencido(lancamento, hoje) : false
  return (
    <TableRow
      onClick={() => onSelecionar(lancamento)}
      className="cursor-pointer transition-colors hover:bg-muted/30"
    >
      <TableCell className="min-w-[130px] max-w-[260px] pl-4 font-medium">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate" title={lancamento.descricao}>
            {nomeVisivel(lancamento)}
          </span>
          <SeloParcela lancamento={lancamento} />
          {lancamento.pessoal && (
            <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
              Pessoal
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="min-w-[90px] max-w-[140px] text-muted-foreground">
        <span className="block truncate" title={nomeCliente(lancamento.clienteId)}>
          {nomeCliente(lancamento.clienteId)}
        </span>
      </TableCell>
      <TableCell className="min-w-[85px] whitespace-nowrap">
        <span className="block max-w-[130px] truncate" title={lancamento.categoria}>
          {lancamento.categoria}
        </span>
      </TableCell>
      <TableCell className="min-w-[80px] whitespace-nowrap text-muted-foreground">
        <span className="block truncate">
          {lancamento.formaPagamento
            ? (rotuloFormaPagamento[lancamento.formaPagamento] ??
              lancamento.formaPagamento)
            : "—"}
        </span>
      </TableCell>
      <TableCell className="min-w-[85px] whitespace-nowrap">
        <span
          className={cn(
            vencido && lancamento.status !== "pago" && "font-bold text-destructive"
          )}
        >
          {formatarData(lancamento.vencimento)}
        </span>
      </TableCell>
      <TableCell
        className={cn(
          "min-w-[95px] whitespace-nowrap text-right font-bold tabular-nums",
          lancamento.tipo === "receita"
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-destructive"
        )}
      >
        {lancamento.tipo === "receita" ? "+ " : "− "}
        {formatarMoeda(lancamento.valor)}
      </TableCell>
      <TableCell className="min-w-[125px] whitespace-nowrap pr-5 text-right">
        <div className="flex flex-col items-end gap-0.5">
          <Situacao lancamento={lancamento} hoje={hoje} />
          {lancamento.status === "pago" && lancamento.pagoEm && (
            <span className="block whitespace-nowrap text-[10px] text-muted-foreground">
              Baixado em {formatarData(lancamento.pagoEm)}
            </span>
          )}
        </div>
      </TableCell>
    </TableRow>
  )
}

function LinhaCabecalho({
  titulo,
  detalhe,
  aberto,
  tom = "neutro",
  direita,
  onToggle,
}: {
  titulo: string
  detalhe?: string
  aberto: boolean
  tom?: "neutro" | "alerta" | "atual"
  direita?: React.ReactNode
  onToggle: () => void
}) {
  return (
    <TableRow
      onClick={onToggle}
      className={cn(
        "cursor-pointer border-y",
        tom === "alerta" && "bg-destructive/10 hover:bg-destructive/15",
        tom === "atual" && "bg-primary/5 hover:bg-primary/10",
        tom === "neutro" && "bg-muted/40 hover:bg-muted/70"
      )}
    >
      <TableCell colSpan={COLUNAS - 1} className="py-2.5 pl-4">
        <span className="flex items-center gap-2">
          {aberto ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          {tom === "alerta" && (
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
          )}
          <span
            className={cn(
              "text-sm font-black tracking-tight",
              tom === "alerta" && "text-destructive"
            )}
          >
            {titulo}
          </span>
          {detalhe && (
            <span className="text-[11px] font-medium text-muted-foreground">
              {detalhe}
            </span>
          )}
        </span>
      </TableCell>
      <TableCell className="py-2.5 pr-5 text-right">{direita}</TableCell>
    </TableRow>
  )
}

function Vazio({ mensagem }: { mensagem: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card/50 p-8 text-center">
      <Wallet className="mb-2 h-10 w-10 text-muted-foreground/50" />
      <p className="font-semibold text-foreground">{mensagem}</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">
        Tente mudar os filtros ou a busca.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- lista

export function ListaLancamentos({
  lancamentos,
  clientes,
  hoje,
  buscaAtiva,
  onSelecionar,
  mesesAFrente = 3,
}: {
  /** Já filtrados pela página. */
  lancamentos: LancamentoFinanceiro[]
  clientes: Cliente[]
  hoje: Date | null
  /** Com busca ou filtro de cliente, a lista vira plana: agrupar atrapalha. */
  buscaAtiva: boolean
  onSelecionar: (l: LancamentoFinanceiro) => void
  mesesAFrente?: number
}) {
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  const nomeCliente = useMemo(() => {
    const porId = new Map(clientes.map((c) => [c.id, c.nome]))
    return (id?: string) => (id ? (porId.get(id) ?? "—") : "—")
  }, [clientes])

  const agrupado = useMemo(
    () => agruparFinanceiro(lancamentos, hoje ?? new Date(), { mesesAFrente }),
    [lancamentos, hoje, mesesAFrente]
  )

  function alternar(chave: string) {
    setAbertos((atual) => {
      const novo = new Set(atual)
      if (novo.has(chave)) novo.delete(chave)
      else novo.add(chave)
      return novo
    })
  }

  // O mês corrente nasce aberto; os demais obedecem ao que a pessoa clicou.
  const estaAberto = (bloco: BlocoMes) =>
    abertos.has(bloco.chave) !== bloco.aberto

  const proximos = agrupado.meses.filter((m) => !m.distante)
  const distantes = agrupado.meses.filter((m) => m.distante)
  const verDistantes = abertos.has(CHAVE_DISTANTES)
  const verAnteriores = abertos.has(CHAVE_ANTERIORES)
  const verVencidos = abertos.has(CHAVE_VENCIDOS)

  const comuns = { hoje, nomeCliente, onSelecionar }

  if (lancamentos.length === 0) {
    return <Vazio mensagem="Nenhum lançamento encontrado" />
  }

  // Busca: resultado direto, sem blocos.
  if (buscaAtiva) {
    const ordenados = [...lancamentos].sort(
      (a, b) =>
        new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime()
    )
    return (
      <>
        <p className="text-xs font-semibold text-muted-foreground">
          {ordenados.length} resultado{ordenados.length === 1 ? "" : "s"}
        </p>
        <div className="flex flex-col gap-2.5 md:hidden">
          {ordenados.map((l) => (
            <CardLancamento key={l.id} lancamento={l} {...comuns} />
          ))}
        </div>
        <div className="hidden w-full max-w-full overflow-x-auto rounded-2xl border border-border/80 bg-card shadow-2xs md:block">
          <Table className="w-full text-xs sm:text-sm">
            <Cabecalho />
            <TableBody>
              {ordenados.map((l) => (
                <LinhaLancamento key={l.id} lancamento={l} {...comuns} />
              ))}
            </TableBody>
          </Table>
        </div>
      </>
    )
  }

  const blocosVisiveis = [
    ...proximos,
    ...(verDistantes ? distantes : []),
    ...(verAnteriores ? agrupado.anteriores : []),
  ]

  return (
    <>
      {/* CELULAR */}
      <div className="flex flex-col gap-3 md:hidden">
        {agrupado.vencidos.quantidade > 0 && (
          <div className="flex flex-col gap-2.5">
            <CabecalhoBloco
              tom="alerta"
              titulo={`${agrupado.vencidos.quantidade} vencido${agrupado.vencidos.quantidade === 1 ? "" : "s"}`}
              detalhe="precisam de atenção"
              aberto={verVencidos}
              onToggle={() => alternar(CHAVE_VENCIDOS)}
              direita={
                <span className="text-sm font-black tabular-nums text-destructive">
                  {formatarMoeda(agrupado.vencidos.total)}
                </span>
              }
            />
            {verVencidos &&
              agrupado.vencidos.itens.map((l) => (
                <CardLancamento key={l.id} lancamento={l} {...comuns} />
              ))}
          </div>
        )}

        {blocosVisiveis.map((bloco) => (
          <div key={bloco.chave} className="flex flex-col gap-2.5">
            <CabecalhoBloco
              tom={bloco.aberto ? "atual" : "neutro"}
              titulo={bloco.rotulo}
              detalhe={`${bloco.quantidade} lançamento${bloco.quantidade === 1 ? "" : "s"}`}
              aberto={estaAberto(bloco)}
              onToggle={() => alternar(bloco.chave)}
              direita={<ResumoDoMes bloco={bloco} />}
            />
            {estaAberto(bloco) &&
              bloco.itens.map((item) =>
                item.tipo === "lancamento" ? (
                  <CardLancamento
                    key={item.lancamento.id}
                    lancamento={item.lancamento}
                    {...comuns}
                  />
                ) : (
                  <CardPagas
                    key={`${bloco.chave}-pagas`}
                    item={item}
                    aberto={abertos.has(`${bloco.chave}-pagas`)}
                    onToggle={() => alternar(`${bloco.chave}-pagas`)}
                    {...comuns}
                  />
                )
              )}
          </div>
        ))}

        {distantes.length > 0 && !verDistantes && (
          <CabecalhoBloco
            titulo={`Ver os outros ${distantes.length} meses`}
            detalhe={`até ${distantes[distantes.length - 1].rotulo}`}
            aberto={false}
            onToggle={() => alternar(CHAVE_DISTANTES)}
          />
        )}
        {agrupado.anteriores.length > 0 && !verAnteriores && (
          <CabecalhoBloco
            titulo="Meses anteriores"
            detalhe={`${agrupado.anteriores.length} ${agrupado.anteriores.length === 1 ? "mês" : "meses"} de histórico`}
            aberto={false}
            onToggle={() => alternar(CHAVE_ANTERIORES)}
          />
        )}
      </div>

      {/* DESKTOP */}
      <div className="hidden w-full max-w-full overflow-x-auto rounded-2xl border border-border/80 bg-card shadow-2xs md:block">
        <Table className="w-full text-xs sm:text-sm">
          <Cabecalho />
          <TableBody>
            {agrupado.vencidos.quantidade > 0 && (
              <>
                <LinhaCabecalho
                  tom="alerta"
                  titulo={`${agrupado.vencidos.quantidade} vencido${agrupado.vencidos.quantidade === 1 ? "" : "s"}`}
                  detalhe="precisam de atenção"
                  aberto={verVencidos}
                  onToggle={() => alternar(CHAVE_VENCIDOS)}
                  direita={
                    <span className="text-sm font-black tabular-nums text-destructive">
                      {formatarMoeda(agrupado.vencidos.total)}
                    </span>
                  }
                />
                {verVencidos &&
                  agrupado.vencidos.itens.map((l) => (
                    <LinhaLancamento key={l.id} lancamento={l} {...comuns} />
                  ))}
              </>
            )}

            {blocosVisiveis.map((bloco) => (
              <Bloco
                key={bloco.chave}
                bloco={bloco}
                aberto={estaAberto(bloco)}
                pagasAbertas={abertos.has(`${bloco.chave}-pagas`)}
                onToggle={() => alternar(bloco.chave)}
                onTogglePagas={() => alternar(`${bloco.chave}-pagas`)}
                {...comuns}
              />
            ))}

            {distantes.length > 0 && !verDistantes && (
              <LinhaCabecalho
                titulo={`Ver os outros ${distantes.length} meses`}
                detalhe={`até ${distantes[distantes.length - 1].rotulo}`}
                aberto={false}
                onToggle={() => alternar(CHAVE_DISTANTES)}
              />
            )}
            {agrupado.anteriores.length > 0 && !verAnteriores && (
              <LinhaCabecalho
                titulo="Meses anteriores"
                detalhe={`${agrupado.anteriores.length} ${agrupado.anteriores.length === 1 ? "mês" : "meses"} de histórico`}
                aberto={false}
                onToggle={() => alternar(CHAVE_ANTERIORES)}
              />
            )}
          </TableBody>
        </Table>
      </div>
    </>
  )
}

function Cabecalho() {
  return (
    <TableHeader className="bg-muted/40">
      <TableRow>
        <TableHead className="min-w-[130px] max-w-[260px] pl-4 font-bold text-foreground">
          Descrição
        </TableHead>
        <TableHead className="min-w-[90px] max-w-[140px] font-bold text-foreground">
          Cliente
        </TableHead>
        <TableHead className="min-w-[85px] whitespace-nowrap font-bold text-foreground">
          Categoria
        </TableHead>
        <TableHead className="min-w-[80px] whitespace-nowrap font-bold text-foreground">
          Forma
        </TableHead>
        <TableHead className="min-w-[85px] whitespace-nowrap font-bold text-foreground">
          Vencimento
        </TableHead>
        <TableHead className="min-w-[95px] whitespace-nowrap text-right font-bold text-foreground">
          Valor
        </TableHead>
        <TableHead className="min-w-[125px] whitespace-nowrap pr-5 text-right font-bold text-foreground">
          Status
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function Bloco({
  bloco,
  aberto,
  pagasAbertas,
  onToggle,
  onTogglePagas,
  ...comuns
}: {
  bloco: BlocoMes
  aberto: boolean
  pagasAbertas: boolean
  onToggle: () => void
  onTogglePagas: () => void
  hoje: Date | null
  nomeCliente: (id?: string) => string
  onSelecionar: (l: LancamentoFinanceiro) => void
}) {
  return (
    <>
      <LinhaCabecalho
        tom={bloco.aberto ? "atual" : "neutro"}
        titulo={bloco.rotulo}
        detalhe={`${bloco.quantidade} lançamento${bloco.quantidade === 1 ? "" : "s"}`}
        aberto={aberto}
        onToggle={onToggle}
        direita={<ResumoDoMes bloco={bloco} />}
      />
      {aberto &&
        bloco.itens.map((item) =>
          item.tipo === "lancamento" ? (
            <LinhaLancamento
              key={item.lancamento.id}
              lancamento={item.lancamento}
              {...comuns}
            />
          ) : (
            <LinhasPagas
              key={`${bloco.chave}-pagas`}
              item={item}
              aberto={pagasAbertas}
              onToggle={onTogglePagas}
              {...comuns}
            />
          )
        )}
    </>
  )
}

function LinhasPagas({
  item,
  aberto,
  onToggle,
  ...comuns
}: {
  item: Extract<ItemMes, { tipo: "pagas" }>
  aberto: boolean
  onToggle: () => void
  hoje: Date | null
  nomeCliente: (id?: string) => string
  onSelecionar: (l: LancamentoFinanceiro) => void
}) {
  return (
    <>
      <TableRow
        onClick={onToggle}
        className="cursor-pointer bg-muted/20 hover:bg-muted/40"
      >
        <TableCell colSpan={COLUNAS - 1} className="pl-10 text-muted-foreground">
          <span className="flex items-center gap-2">
            {aberto ? (
              <ChevronDown className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">
              {item.itens.length} já {item.itens.length === 1 ? "pago" : "pagos"} neste
              mês
            </span>
          </span>
        </TableCell>
        <TableCell className="pr-5 text-right font-semibold tabular-nums text-muted-foreground">
          {formatarMoeda(item.total)}
        </TableCell>
      </TableRow>
      {aberto &&
        item.itens.map((l) => (
          <LinhaLancamento key={l.id} lancamento={l} {...comuns} />
        ))}
    </>
  )
}
