// Regras puras para a mensalidade recorrente do sistema (Noroeste Sistemas).
// Todas as datas são manipuladas em YYYY-MM-DD (UTC / fuso São Paulo) para
// evitar deslocamento de dia no navegador.

export interface ConfigMensalidadeSistema {
  valorMensal: number
  diaVencimento: number
  chavePix: string
  favorecido: string
  prestadorNome: string
}

export interface MensalidadeSistemaItem {
  id: string
  competencia: string // YYYY-MM
  label: string // ex: "Mensalidade — Dezembro/2026"
  valor: number
  vencimento: string // YYYY-MM-DD
  pagoEm: string | null // YYYY-MM-DD
  formaPagamento: string
  observacao: string
}

export type StatusMensalidadeSistema = "pago" | "atrasado" | "vence_hoje" | "a_vencer"

export const CONFIG_MENSALIDADE_PADRAO: ConfigMensalidadeSistema = {
  valorMensal: 500,
  diaVencimento: 20,
  chavePix: "luizfelippefagundes06@gmail.com",
  favorecido: "Luiz Felippe Silva Fagundes",
  prestadorNome: "Noroeste Sistemas",
}

const MESES_PT = [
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

export function hojeISOBrasil(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export function formatarDataCURTA(iso: string | null): string {
  if (!iso) return "—"
  const [y, m, d] = iso.slice(0, 10).split("-")
  if (!y || !m || !d) return "—"
  return `${d}/${m}/${y}`
}

export function montarDataVencimento(ano: number, mes1a12: number, diaVencimento: number): string {
  const ultimoDia = new Date(Date.UTC(ano, mes1a12, 0)).getUTCDate()
  const dia = Math.max(1, Math.min(diaVencimento, ultimoDia))
  return `${ano}-${String(mes1a12).padStart(2, "0")}-${String(dia).padStart(2, "0")}`
}

export function rotuloCompetencia(ano: number, mes1a12: number): string {
  const nomeMes = MESES_PT[(mes1a12 - 1 + 12) % 12] || String(mes1a12)
  return `Mensalidade — ${nomeMes}/${ano}`
}

/**
 * Gera a lista das próximas `qtdMeses` competências recorrentes a partir de
 * `referenciaIso` (YYYY-MM-DD), sempre fechando no `diaVencimento` (ex: dia 20).
 */
export function gerarCronogramaRecorrente(
  config: Pick<ConfigMensalidadeSistema, "valorMensal" | "diaVencimento">,
  referenciaIso: string = hojeISOBrasil(),
  qtdMeses: number = 12
): Array<Pick<MensalidadeSistemaItem, "id" | "competencia" | "label" | "valor" | "vencimento">> {
  const [anoBase, mesBase] = referenciaIso.slice(0, 7).split("-").map(Number)
  const itens: Array<Pick<MensalidadeSistemaItem, "id" | "competencia" | "label" | "valor" | "vencimento">> = []

  for (let i = 0; i < qtdMeses; i++) {
    const dt = new Date(Date.UTC(anoBase, mesBase - 1 + i, 1))
    const ano = dt.getUTCFullYear()
    const mes = dt.getUTCMonth() + 1
    const competencia = `${ano}-${String(mes).padStart(2, "0")}`
    itens.push({
      id: `mens-${competencia}`,
      competencia,
      label: rotuloCompetencia(ano, mes),
      valor: Math.round((Number(config.valorMensal) || 500) * 100) / 100,
      vencimento: montarDataVencimento(ano, mes, Number(config.diaVencimento) || 20),
    })
  }
  return itens
}

export function statusMensalidade(
  item: Pick<MensalidadeSistemaItem, "pagoEm" | "vencimento">,
  hojeIso: string = hojeISOBrasil()
): StatusMensalidadeSistema {
  if (item.pagoEm) return "pago"
  if (item.vencimento < hojeIso) return "atrasado"
  if (item.vencimento === hojeIso) return "vence_hoje"
  return "a_vencer"
}

export function resumirMensalidades(
  itens: MensalidadeSistemaItem[],
  hojeIso: string = hojeISOBrasil()
) {
  let totalPago = 0
  let qtdPagas = 0
  let totalVencido = 0
  let qtdVencidas = 0
  let proximo: MensalidadeSistemaItem | null = null

  const ordenados = [...itens].sort((a, b) => a.vencimento.localeCompare(b.vencimento))

  for (const item of ordenados) {
    const st = statusMensalidade(item, hojeIso)
    if (st === "pago") {
      totalPago += item.valor
      qtdPagas += 1
    } else {
      if (!proximo) proximo = item
      if (st === "atrasado" || st === "vence_hoje") {
        totalVencido += item.valor
        qtdVencidas += 1
      }
    }
  }

  return {
    totalPago: Math.round(totalPago * 100) / 100,
    qtdPagas,
    totalVencido: Math.round(totalVencido * 100) / 100,
    qtdVencidas,
    proximo,
    emDia: qtdVencidas === 0,
  }
}

// Identificação do prestador (Luiz Felippe / Noroeste Sistemas) — único autorizado
// a dar baixa, desfazer baixa ou alterar valor/vencimento/chave PIX.
const IDS_PRESTADOR = new Set([
  "user_3KWECWWl9p6ppt77dsXkc84kBxS",
  "user_3KVoSBt7flmDH5rVNPebd9n3llS",
])

const EMAILS_PRESTADOR = new Set([
  "luizfelippefagundes06@gmail.com",
  "luizzfelippefagundes@gmail.com",
  "luizfelippefagundes@gmail.com",
])

export function ehPrestadorSistema(params: {
  userId?: string | null
  emails?: Array<string | null | undefined>
}): boolean {
  if (params.userId && IDS_PRESTADOR.has(params.userId)) return true
  const emailsNorm = (params.emails ?? [])
    .filter((e): e is string => Boolean(e))
    .map((e) => e.toLowerCase().trim())

  for (const email of emailsNorm) {
    if (EMAILS_PRESTADOR.has(email)) return true
    if (email.includes("luiz") && email.includes("fagundes")) return true
  }
  return false
}
