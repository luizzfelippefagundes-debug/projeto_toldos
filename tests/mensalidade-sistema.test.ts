import { describe, it, expect } from "vitest"
import {
  ehPrestadorSistema,
  gerarCronogramaRecorrente,
  resumirMensalidades,
  statusMensalidade,
} from "@/lib/mensalidade-sistema"

describe("Mensalidade recorrente do sistema (Noroeste Sistemas)", () => {
  it("gera 12 mensalidades recorrentes de R$ 500,00 vencendo todo dia 20", () => {
    const lista = gerarCronogramaRecorrente(
      { valorMensal: 500, diaVencimento: 20 },
      "2026-12-02",
      12
    )

    expect(lista).toHaveLength(12)
    expect(lista[0]).toEqual({
      id: "mens-2026-12",
      competencia: "2026-12",
      label: "Mensalidade — Dezembro/2026",
      valor: 500,
      vencimento: "2026-12-20",
    })
    expect(lista[1]).toEqual({
      id: "mens-2027-01",
      competencia: "2027-01",
      label: "Mensalidade — Janeiro/2027",
      valor: 500,
      vencimento: "2027-01-20",
    })
    expect(lista[11].vencimento).toBe("2027-11-20")
  })

  it("classifica corretamente status pago, atrasado, vence_hoje e a_vencer", () => {
    expect(statusMensalidade({ pagoEm: "2026-12-18", vencimento: "2026-12-20" }, "2026-12-25")).toBe("pago")
    expect(statusMensalidade({ pagoEm: null, vencimento: "2026-12-20" }, "2026-12-21")).toBe("atrasado")
    expect(statusMensalidade({ pagoEm: null, vencimento: "2026-12-20" }, "2026-12-20")).toBe("vence_hoje")
    expect(statusMensalidade({ pagoEm: null, vencimento: "2026-12-20" }, "2026-12-02")).toBe("a_vencer")
  })

  it("resume totais pagos, vencidos e próximo vencimento", () => {
    const resumo = resumirMensalidades(
      [
        {
          id: "mens-2026-11",
          competencia: "2026-11",
          label: "Mensalidade — Novembro/2026",
          valor: 500,
          vencimento: "2026-11-20",
          pagoEm: "2026-11-20",
          formaPagamento: "PIX",
          observacao: "",
        },
        {
          id: "mens-2026-12",
          competencia: "2026-12",
          label: "Mensalidade — Dezembro/2026",
          valor: 500,
          vencimento: "2026-12-20",
          pagoEm: null,
          formaPagamento: "",
          observacao: "",
        },
      ],
      "2026-12-02"
    )

    expect(resumo.totalPago).toBe(500)
    expect(resumo.qtdPagas).toBe(1)
    expect(resumo.totalVencido).toBe(0)
    expect(resumo.emDia).toBe(true)
    expect(resumo.proximo?.vencimento).toBe("2026-12-20")
  })

  it("autoriza baixa apenas para o prestador (Luiz) e bloqueia cliente (Kaio)", () => {
    expect(
      ehPrestadorSistema({
        userId: "user_3KWECWWl9p6ppt77dsXkc84kBxS",
        emails: ["luizfelippefagundes06@gmail.com"],
      })
    ).toBe(true)

    expect(
      ehPrestadorSistema({
        userId: "user_3KWDdDKvkYbRRJ3QqBXgpgehJ0V",
        emails: ["toldosprint@outlook.com"],
      })
    ).toBe(false)
  })
})
