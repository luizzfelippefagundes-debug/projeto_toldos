import { describe, expect, it } from "vitest"
import { ajustarParcelaIrma } from "@/lib/parcelas"
import type { LancamentoFinanceiro } from "@/lib/types"

const parcela = (id: string, valor: number, extra: Partial<LancamentoFinanceiro> = {}) =>
  ({
    id,
    valor,
    tipo: "receita",
    status: "pendente",
    origem: "orcamento",
    origemId: "orc-1",
    ...extra,
  }) as LancamentoFinanceiro

describe("ajustarParcelaIrma", () => {
  const entrada = parcela("e", 4151.81)
  const restante = parcela("r", 4151.81)

  it("mantém o total do orçamento ao mudar o valor de uma parcela", () => {
    expect(ajustarParcelaIrma([entrada, restante], restante, 4750)).toEqual({ id: "e", valor: 3553.62 })
  })

  it("não mexe quando o valor não mudou", () => {
    expect(ajustarParcelaIrma([entrada, restante], restante, 4151.81)).toBeNull()
  })

  it("não mexe em parcela já paga (permite corrigir a pendente na mão)", () => {
    const paga = parcela("r", 4750, { status: "pago" })
    expect(ajustarParcelaIrma([entrada, paga], entrada, 3553.62)).toBeNull()
  })

  it("não mexe em lançamento manual nem com várias parcelas pendentes", () => {
    const manual = parcela("m", 100, { origem: "manual", origemId: null })
    expect(ajustarParcelaIrma([manual], manual, 200)).toBeNull()
    expect(ajustarParcelaIrma([entrada, restante, parcela("x", 10)], restante, 4750)).toBeNull()
  })

  it("recusa valor que zera ou ultrapassa o que falta", () => {
    expect(ajustarParcelaIrma([entrada, restante], restante, 8303.62)).toEqual({ id: "e", valor: 0 })
    expect(ajustarParcelaIrma([entrada, restante], restante, 9000)?.valor).toBeLessThan(0)
  })
})
