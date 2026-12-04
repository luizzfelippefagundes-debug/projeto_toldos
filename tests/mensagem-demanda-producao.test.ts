import { describe, expect, it } from "vitest"
import { montarMensagemDemandaOrcamento } from "@/lib/notificacoes-producao"
import type { OrcamentoItem } from "@/lib/types"

const base = {
  materialId: "mat-1",
  servicoId: "srv-1",
  largura: 1.4,
  altura: 2.03,
  quantidadeUnidades: 1,
  horasEstimadas: 0,
}

const montar = (item: Partial<OrcamentoItem>, extra = {}) =>
  montarMensagemDemandaOrcamento({
    numero: 10055,
    clienteNome: "Fabriano",
    item: { ...base, ...item } as OrcamentoItem,
    materialPrincipal: "ADESIVO COMUM PLOTAGEM",
    nomesServicos: { "srv-1": "INSTALAÇÃO DE ADESIVO" },
    total: 930.0045999999998,
    ...extra,
  })

describe("mensagem de nova demanda para a produção", () => {
  it("mostra nomes do material e do serviço e a comissão em reais", () => {
    const msg = montar({ comissaoPercent: 2, observacao: "Porta" })
    expect(msg).toContain("*Material:* ADESIVO COMUM PLOTAGEM")
    expect(msg).toContain("*Serviço:* INSTALAÇÃO DE ADESIVO")
    expect(msg).toContain("*Medidas:* 1,4m x 2,03m")
    expect(msg).toContain("*Instrução:* Porta")
    expect(msg).toMatch(/\n\n💰 \*Comissão:\* R\$\s18,60 para cada colaborador/)
    expect(msg).not.toContain("[object Object]")
  })

  it("lista todos os itens do orçamento", () => {
    const msg = montar({
      observacao: "Balcão",
      itensAdicionais: [
        {
          ...base,
          id: "i2",
          servicoId: "nenhum",
          largura: 0.7,
          altura: 1.96,
          quantidadeUnidades: 2,
          observacao: "Porta",
          materialFechado: { id: "m", nome: "LONA", unidade: "m2", quantidade: 1, custo: 1 },
        },
      ],
    })
    expect(msg).toContain("1. ADESIVO COMUM PLOTAGEM — 1,4m x 2,03m — Balcão")
    expect(msg).toContain("2. LONA — 0,7m x 1,96m (2 un.) — Porta")
  })

  it("avisa quando não há serviço e omite comissão quando não há bônus", () => {
    const msg = montar({ servicoId: "" })
    expect(msg).toContain("*Serviço:* não informado no orçamento")
    expect(msg).not.toContain("Comissão")
  })
})
