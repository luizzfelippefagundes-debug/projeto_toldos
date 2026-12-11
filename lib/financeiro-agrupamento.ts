import type { LancamentoFinanceiro } from "./types"
import { interpretarDataLocal } from "./date"
import { estaLancamentoVencido } from "./financeiro"

// A lista do Financeiro passava de 260 linhas numa rolagem só, com parcelas de
// financiamento até 2030 no meio do que vence esta semana. Aqui a lista vira
// blocos: o que está vencido primeiro, depois um bloco por mês. Função pura,
// sem React, para a tabela do desktop e os cards do celular lerem a mesma coisa.

const arredondar = (n: number) => Math.round(n * 100) / 100

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
]

export type ItemMes =
  | { tipo: "lancamento"; lancamento: LancamentoFinanceiro }
  | { tipo: "pagas"; itens: LancamentoFinanceiro[]; total: number }

export interface BlocoMes {
  /** "2026-12" */
  chave: string
  /** "Dezembro 2026" */
  rotulo: string
  itens: ItemMes[]
  aReceber: number
  aPagar: number
  /** Quantos lançamentos o mês tem no total, pagos inclusive. */
  quantidade: number
  /** Só o mês corrente começa aberto. */
  aberto: boolean
  /** Além do horizonte visível: fica atrás do "ver os outros meses". */
  distante: boolean
}

export interface AgrupamentoFinanceiro {
  vencidos: {
    itens: LancamentoFinanceiro[]
    total: number
    quantidade: number
  }
  /** Mês corrente e os seguintes. */
  meses: BlocoMes[]
  /** Meses já passados, do mais recente para o mais antigo. */
  anteriores: BlocoMes[]
}

export interface InfoParcela {
  nome: string
  numero: number
  total: number | null
}

const PARCELA = /^(.*?)\s*\((\d+)(?:\/(\d+))?\)\s*$/

/**
 * "MÁQUINA PLOTER (3/39)" -> nome + posição na série, para a linha mostrar
 * "3 de 39" em vez de cortar a descrição no meio.
 */
export function infoParcela(descricao: string): InfoParcela | null {
  const achado = PARCELA.exec(descricao.trim())
  if (!achado) return null
  const numero = Number(achado[2])
  if (!Number.isInteger(numero) || numero < 1) return null
  const total = achado[3] ? Number(achado[3]) : null
  if (total !== null && (!Number.isInteger(total) || total < numero)) return null
  return { nome: achado[1].trim(), numero, total }
}

export function rotuloMes(chave: string): string {
  const [ano, mes] = chave.split("-").map(Number)
  const nome = MESES[mes - 1]
  if (!nome || !ano) return chave
  return `${nome} ${ano}`
}

function chaveDoMes(data: Date): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`
}

/** Distância em meses entre duas chaves "AAAA-MM". */
function distanciaEmMeses(de: string, ate: string): number {
  const [anoA, mesA] = de.split("-").map(Number)
  const [anoB, mesB] = ate.split("-").map(Number)
  return (anoB - anoA) * 12 + (mesB - mesA)
}

function montarBloco(
  chave: string,
  lancamentos: LancamentoFinanceiro[],
  opcoes: { aberto: boolean; distante: boolean }
): BlocoMes {
  const ordenados = [...lancamentos].sort(
    (a, b) =>
      interpretarDataLocal(a.vencimento).getTime() -
      interpretarDataLocal(b.vencimento).getTime()
  )
  const pagas = ordenados.filter((l) => l.status === "pago")
  const emAberto = ordenados.filter((l) => l.status !== "pago")

  const itens: ItemMes[] = emAberto.map((lancamento) => ({
    tipo: "lancamento" as const,
    lancamento,
  }))
  // O histórico do mês vira uma linha só; continua tudo lá dentro.
  if (pagas.length > 0) {
    itens.push({
      tipo: "pagas",
      itens: pagas,
      total: arredondar(pagas.reduce((s, l) => s + l.valor, 0)),
    })
  }

  return {
    chave,
    rotulo: rotuloMes(chave),
    itens,
    aReceber: arredondar(
      emAberto.filter((l) => l.tipo === "receita").reduce((s, l) => s + l.valor, 0)
    ),
    aPagar: arredondar(
      emAberto.filter((l) => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0)
    ),
    quantidade: ordenados.length,
    aberto: opcoes.aberto,
    distante: opcoes.distante,
  }
}

export function agruparFinanceiro(
  lancamentos: LancamentoFinanceiro[],
  hoje: Date,
  opcoes: { mesesAFrente?: number } = {}
): AgrupamentoFinanceiro {
  const mesesAFrente = opcoes.mesesAFrente ?? 3
  const mesCorrente = chaveDoMes(hoje)

  const vencidos: LancamentoFinanceiro[] = []
  const porMes = new Map<string, LancamentoFinanceiro[]>()

  for (const lancamento of lancamentos) {
    // Vencido sai do seu mês: a pessoa precisa vê-lo hoje, não em novembro.
    if (estaLancamentoVencido(lancamento, hoje)) {
      vencidos.push(lancamento)
      continue
    }
    const data = interpretarDataLocal(lancamento.vencimento)
    if (!Number.isFinite(data.getTime())) continue
    const chave = chaveDoMes(data)
    const grupo = porMes.get(chave) ?? []
    grupo.push(lancamento)
    porMes.set(chave, grupo)
  }

  vencidos.sort(
    (a, b) =>
      interpretarDataLocal(a.vencimento).getTime() -
      interpretarDataLocal(b.vencimento).getTime()
  )

  const chaves = [...porMes.keys()].sort()
  const meses: BlocoMes[] = []
  const anteriores: BlocoMes[] = []

  for (const chave of chaves) {
    const passado = chave < mesCorrente
    const bloco = montarBloco(chave, porMes.get(chave)!, {
      aberto: chave === mesCorrente,
      distante: !passado && distanciaEmMeses(mesCorrente, chave) > mesesAFrente,
    })
    if (passado) anteriores.push(bloco)
    else meses.push(bloco)
  }

  anteriores.reverse()

  return {
    vencidos: {
      itens: vencidos,
      total: arredondar(vencidos.reduce((s, l) => s + l.valor, 0)),
      quantidade: vencidos.length,
    },
    meses,
    anteriores,
  }
}
