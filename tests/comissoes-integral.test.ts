import { describe, it, expect, vi, beforeEach } from "vitest"

const inserts: Array<{ colab: string; valor: number; pecas: number }> = []

vi.mock("@/lib/db", () => ({
  getSql: () => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join(" ")
      if (query.includes("FROM configuracao_bonus_colaboradores")) {
        return []
      }
      if (query.includes("INSERT INTO comissoes_producao")) {
        inserts.push({
          colab: String(values[2]),
          valor: Number(values[10]),
          pecas: Number(values[11]),
        })
        return []
      }
      return []
    }
  },
}))

import { POST } from "@/app/api/comissoes/route"

describe("POST /api/comissoes — regra de comissão integral (não dividida)", () => {
  beforeEach(() => {
    inserts.length = 0
  })

  it("credita o valor integral de 2% (R$ 45,02) para CADA colaborador na OS #10059 mesmo com 2 pessoas", async () => {
    const req = new Request("http://localhost/api/comissoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        colaboradores: [
          { nome: "Alessandro Da Cruz Lima", pecas: 1, valor: 22.51 },
          { nome: "josue batista alves", pecas: 1, valor: 22.51 },
        ],
        origem_tipo: "orcamento",
        origem_id: "orc-10059",
        numero: 10059,
        cliente_nome: "FARMÁCIA PREÇO BAIXO",
        produto_nome: "Comunicação Visual",
        valor_pedido: 2250.94,
        comissao_percent: 2,
        valor_comissao: 45.02,
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    expect(inserts).toHaveLength(2)
    expect(inserts[0]).toEqual({
      colab: "Alessandro Da Cruz Lima",
      valor: 45.02,
      pecas: 1,
    })
    expect(inserts[1]).toEqual({
      colab: "josue batista alves",
      valor: 45.02,
      pecas: 1,
    })
  })
})
