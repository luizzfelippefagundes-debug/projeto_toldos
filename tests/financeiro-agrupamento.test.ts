import { describe, it, expect } from "vitest"
import {
  agruparFinanceiro,
  infoParcela,
  rotuloMes,
} from "@/lib/financeiro-agrupamento"
import type { LancamentoFinanceiro } from "@/lib/types"

const HOJE = new Date(2026, 11, 11) // 11/12/2026

let seq = 0
function lanc(
  vencimento: string,
  extra: Partial<LancamentoFinanceiro> = {}
): LancamentoFinanceiro {
  seq += 1
  return {
    id: `lan-${seq}`,
    descricao: extra.descricao ?? `Lançamento ${seq}`,
    tipo: "despesa",
    categoria: "Geral",
    valor: 100,
    vencimento: `${vencimento}T00:00:00.000Z`,
    status: "pendente",
    origem: "manual",
    origemId: null,
    criadoEm: "2026-01-01T00:00:00.000Z",
    ...extra,
  }
}

describe("rotuloMes", () => {
  it("escreve o mês por extenso", () => {
    expect(rotuloMes("2026-12")).toBe("Dezembro 2026")
    expect(rotuloMes("2027-01")).toBe("Janeiro 2027")
  })
})

describe("infoParcela", () => {
  it("separa o nome do número da parcela", () => {
    expect(infoParcela("MÁQUINA PLOTER IMPRESSÃO (3/39)")).toEqual({
      nome: "MÁQUINA PLOTER IMPRESSÃO",
      numero: 3,
      total: 39,
    })
  })

  it("entende a série sem total", () => {
    expect(infoParcela("BELA CASA (2)")).toEqual({
      nome: "BELA CASA",
      numero: 2,
      total: null,
    })
  })

  it("devolve null quando não é parcela", () => {
    expect(infoParcela("INTERNET")).toBeNull()
    // Parênteses que não são numeração de parcela não contam.
    expect(infoParcela("SANTA JULIA (DOC #3007)")).toBeNull()
  })
})

describe("agruparFinanceiro", () => {
  it("separa os vencidos em um bloco próprio, fora dos meses", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-11-28", { descricao: "Atrasado" }),
        lanc("2026-12-05", { descricao: "Atrasado do mês" }),
        lanc("2026-12-20", { descricao: "Ainda vai vencer" }),
      ],
      HOJE
    )

    expect(r.vencidos.quantidade).toBe(2)
    expect(r.vencidos.total).toBe(200)
    const dezembro = r.meses.find((m) => m.chave === "2026-12")
    expect(dezembro?.itens).toHaveLength(1)
  })

  it("não trata como vencido o que vence hoje nem o que já foi pago", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-12-11", { descricao: "Vence hoje" }),
        lanc("2026-10-01", { status: "pago", pagoEm: "2026-10-01T00:00:00.000Z" }),
      ],
      HOJE
    )

    expect(r.vencidos.quantidade).toBe(0)
  })

  it("recolhe os pagos do mês em um único item", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-12-02", { status: "pago", valor: 40 }),
        lanc("2026-12-03", { status: "pago", valor: 60 }),
        lanc("2026-12-20", { descricao: "Em aberto" }),
      ],
      HOJE
    )

    const dezembro = r.meses.find((m) => m.chave === "2026-12")!
    const pagas = dezembro.itens.find((i) => i.tipo === "pagas")
    expect(pagas).toBeDefined()
    if (pagas?.tipo === "pagas") {
      expect(pagas.itens).toHaveLength(2)
      expect(pagas.total).toBe(100)
    }
    // O item recolhido não conta como linha solta da lista.
    expect(dezembro.itens.filter((i) => i.tipo === "lancamento")).toHaveLength(1)
  })

  it("abre o mês atual e deixa os seguintes recolhidos", () => {
    const r = agruparFinanceiro(
      [lanc("2026-12-20"), lanc("2027-01-20"), lanc("2027-02-20")],
      HOJE
    )

    expect(r.meses[0].chave).toBe("2026-12")
    expect(r.meses[0].aberto).toBe(true)
    expect(r.meses[1].aberto).toBe(false)
  })

  it("marca como distante o que passa do limite de meses à frente", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-12-20"),
        lanc("2027-01-20"),
        lanc("2027-02-20"),
        lanc("2027-03-20"),
        lanc("2029-05-20"),
      ],
      HOJE,
      { mesesAFrente: 3 }
    )

    const proximos = r.meses.filter((m) => !m.distante).map((m) => m.chave)
    expect(proximos).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"])
    expect(r.meses.filter((m) => m.distante).map((m) => m.chave)).toEqual([
      "2029-05",
    ])
  })

  it("soma receber e pagar de cada mês separadamente", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-12-20", { tipo: "receita", valor: 300 }),
        lanc("2026-12-21", { tipo: "despesa", valor: 50 }),
        lanc("2026-12-22", { tipo: "despesa", valor: 25 }),
      ],
      HOJE
    )

    const dezembro = r.meses[0]
    expect(dezembro.aReceber).toBe(300)
    expect(dezembro.aPagar).toBe(75)
  })

  it("joga os meses passados no histórico, em ordem do mais recente", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-10-02", { status: "pago" }),
        lanc("2026-11-02", { status: "pago" }),
        lanc("2026-12-20"),
      ],
      HOJE
    )

    expect(r.meses.map((m) => m.chave)).toEqual(["2026-12"])
    expect(r.anteriores.map((m) => m.chave)).toEqual(["2026-11", "2026-10"])
  })

  it("ordena os lançamentos do mês por vencimento", () => {
    const r = agruparFinanceiro(
      [
        lanc("2026-12-28", { descricao: "C" }),
        lanc("2026-12-14", { descricao: "A" }),
        lanc("2026-12-20", { descricao: "B" }),
      ],
      HOJE
    )

    const nomes = r.meses[0].itens.flatMap((i) =>
      i.tipo === "lancamento" ? [i.lancamento.descricao] : []
    )
    expect(nomes).toEqual(["A", "B", "C"])
  })

  it("espalha as parcelas de um financiamento pelos seus meses", () => {
    const parcelas = Array.from({ length: 31 }, (_, i) =>
      lanc(
        `${2026 + Math.floor((11 + i) / 12)}-${String(((11 + i) % 12) + 1).padStart(2, "0")}-28`,
        { descricao: `Boleto — AYMORE (${i + 1}/31)` }
      )
    )
    const r = agruparFinanceiro(parcelas, HOJE, { mesesAFrente: 3 })

    // Cada mês recebe uma parcela só, em vez das 31 na mesma tela.
    for (const mes of r.meses) {
      expect(mes.itens.filter((i) => i.tipo === "lancamento")).toHaveLength(1)
    }
    expect(r.meses.filter((m) => !m.distante)).toHaveLength(4)
  })

  it("devolve estrutura vazia sem lançamentos", () => {
    const r = agruparFinanceiro([], HOJE)
    expect(r.vencidos.quantidade).toBe(0)
    expect(r.meses).toEqual([])
    expect(r.anteriores).toEqual([])
  })
})
