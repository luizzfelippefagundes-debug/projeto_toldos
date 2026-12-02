import { describe, it, expect, vi, beforeEach } from "vitest"

const recibosInseridos: any[] = []
const comissoesBaixadas: string[][] = []
const lancamentosFin: any[] = []

vi.mock("@/lib/migracoes", () => ({
  garantirColunasRh: vi.fn(async () => {}),
}))

vi.mock("@/lib/db", () => ({
  getSql: () => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join(" ")
      if (query.includes("SELECT id, valor_comissao")) {
        return [
          { id: "com-1", valor_comissao: 45.02, numero: 10059, criado_em: "2026-12-01T12:00:00Z", produto_nome: "Adesivo", cliente_nome: "Farmácia" },
          { id: "com-2", valor_comissao: 38.70, numero: 10060, criado_em: "2026-12-01T13:00:00Z", produto_nome: "Placa", cliente_nome: "Loja" },
        ]
      }
      if (query.includes("SELECT numero_recibo FROM recibos_comissao")) {
        return []
      }
      if (query.includes("INSERT INTO recibos_comissao")) {
        recibosInseridos.push({
          numero_recibo: values[1],
          colaborador_nome: values[3],
          valor_total: values[6],
          tipo_recibo: values[15],
          valor_fixo: values[16],
          valor_comissoes: values[17],
          outros_acrescimos: values[18],
          descontos: values[20],
          referencia_periodo: values[22],
        })
        return []
      }
      if (query.includes("UPDATE comissoes_producao")) {
        comissoesBaixadas.push(values[3] as string[])
        return []
      }
      if (query.includes("INSERT INTO lancamentos_financeiros")) {
        lancamentosFin.push({
          descricao: values[1],
          valor: values[2],
          categoria: values[3],
        })
        return []
      }
      return []
    }
  },
}))

import { POST } from "@/app/api/comissoes/pagar/route"

describe("POST /api/comissoes/pagar — Contracheque RH (Fixo + Bônus + Extras - Descontos)", () => {
  beforeEach(() => {
    recibosInseridos.length = 0
    comissoesBaixadas.length = 0
    lancamentosFin.length = 0
  })

  it("gera contracheque completo somando salário fixo + bônus + extras menos vales/descontos", async () => {
    const req = new Request("http://localhost/api/comissoes/pagar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        colaborador_nome: "Alessandro Da Cruz Lima",
        comissao_ids: ["com-1", "com-2"],
        incluir_comissoes: true,
        valor_fixo: 1500,
        periodicidade_fixo: "mensal",
        outros_acrescimos: 100,
        descricao_acrescimos: "Hora extra sábado",
        descontos: 200,
        descricao_descontos: "Vale quarta-feira",
        referencia_periodo: "Dezembro/2026",
        cargo_colaborador: "Instalador",
        forma_pagamento: "pix",
        criar_lancamento_financeiro: true,
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    const data = await res.json()

    // 1500 (fixo) + 83.72 (comissões) + 100 (extra) - 200 (desconto) = 1483.72
    expect(data.ok).toBe(true)
    expect(data.tipoRecibo).toBe("contracheque")
    expect(data.totalPago).toBe(1483.72)
    expect(data.valorFixo).toBe(1500)
    expect(data.valorComissoes).toBe(83.72)
    expect(data.descontos).toBe(200)

    expect(recibosInseridos).toHaveLength(1)
    expect(recibosInseridos[0].tipo_recibo).toBe("contracheque")
    expect(recibosInseridos[0].valor_total).toBe(1483.72)
    expect(comissoesBaixadas).toEqual([["com-1", "com-2"]])
    expect(lancamentosFin[0].categoria).toBe("Folha / RH")
    expect(lancamentosFin[0].valor).toBe(1483.72)
  })

  it("permite emitir contracheque apenas com valor fixo (sem comissões pendentes)", async () => {
    const req = new Request("http://localhost/api/comissoes/pagar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        colaborador_nome: "Poliany Barbosa de Souza",
        comissao_ids: [],
        incluir_comissoes: false,
        valor_fixo: 1800,
        periodicidade_fixo: "mensal",
        referencia_periodo: "Dezembro/2026",
        forma_pagamento: "pix",
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    const data = await res.json()

    expect(data.ok).toBe(true)
    expect(data.tipoRecibo).toBe("contracheque")
    expect(data.totalPago).toBe(1800)
    expect(data.quantidadePaga).toBe(0)
    expect(comissoesBaixadas).toHaveLength(0)
  })
})
