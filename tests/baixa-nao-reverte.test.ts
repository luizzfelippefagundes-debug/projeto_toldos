import { describe, it, expect, vi, beforeEach } from "vitest"

// Reproduz o caso real do orçamento #10028 (LORENA MARTINS):
// o recibo da parcela "restante" foi enviado ao cliente em 01/12, mas o
// pagamento só ficou gravado em 11/12 — ou seja, um PUT posterior, montado a
// partir de um snapshot antigo da tela (status "pendente"), rebaixou a baixa
// que já tinha acontecido. Como o rebaixamento também destrava o recibo, o
// cliente recebeu o mesmo PDF duas vezes.

const envioMock = vi.fn(async (..._args: unknown[]) => ({ ok: true }))

const estadoBanco = {
  id: "lan-restante",
  status: "pendente",
  recibo_enviado_em: null as string | null,
  pago_em: null as string | null,
  cliente_id: "cli-1",
  valor: 1727.8,
  descricao: "Orçamento #10028 — LORENA MARTINS · Restante 50%",
  origem: "orcamento",
  origem_id: null as string | null,
  parcela: null as string | null,
  forma_pagamento: "pix",
  criado_em: new Date().toISOString(),
}

vi.mock("@/lib/migracoes", () => ({
  garantirColunasLancamentos: vi.fn(async () => {}),
}))
vi.mock("@/lib/evolution-api", () => ({
  enviarDocumentoWhatsapp: (...args: unknown[]) => envioMock(...args),
}))
vi.mock("@/lib/pdf-recibo-servidor", () => ({
  gerarPdfReciboServidor: vi.fn(async () => Buffer.from("%PDF-1.4 fake")),
}))
vi.mock("@/lib/bot-registro", () => ({
  registrarMensagemBot: vi.fn(async () => {}),
}))

vi.mock("@/lib/db", () => ({
  getSql: () => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const q = strings.join(" ")
      if (q.includes("UPDATE lancamentos_financeiros AS l SET")) {
        const statusAnterior = estadoBanco.status
        const reciboAnterior = estadoBanco.recibo_enviado_em
        // Espelha o CASE da query: parâmetros na ordem
        // 0..4 descricao/tipo/categoria/valor/vencimento,
        // 5 manterPagamento, 6 status, 7 manterPagamento, 8 pago_em.
        const manterPagamento = values[5] === true
        const statusPedido = String(values[6])
        const pagoEmPedido = values[8] == null ? null : String(values[8])
        if (!(manterPagamento && statusAnterior === "pago")) {
          estadoBanco.status = statusPedido
          estadoBanco.pago_em = pagoEmPedido
        }
        return [
          {
            status_anterior: statusAnterior,
            recibo_anterior: reciboAnterior,
            status_atual: estadoBanco.status,
            pago_em_atual: estadoBanco.pago_em,
          },
        ]
      }
      if (
        q.includes("SET recibo_enviado_em =") &&
        q.includes("recibo_enviado_em IS NULL")
      ) {
        if (estadoBanco.recibo_enviado_em !== null) return []
        estadoBanco.recibo_enviado_em = String(values[0])
        return [{ id: estadoBanco.id }]
      }
      if (q.includes("SET recibo_enviado_em = NULL")) {
        estadoBanco.recibo_enviado_em = null
        return []
      }
      if (q.includes("SELECT * FROM lancamentos_financeiros WHERE id =")) {
        return [{ ...estadoBanco }]
      }
      if (q.includes("SELECT nome, telefone FROM clientes")) {
        return [{ nome: "LORENA MARTINS", telefone: "27999999999" }]
      }
      if (q.includes("SELECT nome FROM clientes")) return [{ nome: "LORENA MARTINS" }]
      return []
    }
  },
}))

import { PUT } from "@/app/api/lancamentos/[id]/route"

const corpo = (extra: Record<string, unknown> = {}) => ({
  id: "lan-restante",
  descricao: "Orçamento #10028 — LORENA MARTINS · Restante 50%",
  tipo: "receita",
  categoria: "Orçamento",
  valor: 1727.8,
  vencimento: "2026-11-23",
  status: "pago",
  pagoEm: new Date().toISOString(),
  origem: "orcamento",
  origemId: "orc-abg29u5p",
  criadoEm: new Date().toISOString(),
  clienteId: "cli-1",
  formaPagamento: "pix",
  ...extra,
})

const enviar = (body: Record<string, unknown>) =>
  PUT(
    new Request("http://localhost/api/lancamentos/lan-restante", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "lan-restante" }) }
  )

describe("Baixa de pagamento não pode ser desfeita por um PUT sem intenção", () => {
  beforeEach(() => {
    envioMock.mockClear()
    estadoBanco.status = "pendente"
    estadoBanco.recibo_enviado_em = null
    estadoBanco.pago_em = null
  })

  it("mantém o lançamento pago quando chega um PUT com snapshot antigo (pendente)", async () => {
    const baixa = await enviar(corpo())
    expect((await baixa.json()).reciboWhatsapp?.ok).toBe(true)
    expect(estadoBanco.status).toBe("pago")
    expect(envioMock).toHaveBeenCalledTimes(1)

    // Ex.: ajuste do valor da parcela irmã, enviado com o objeto inteiro de
    // um snapshot anterior à baixa.
    const res = await enviar(corpo({ status: "pendente", pagoEm: undefined }))
    const json = await res.json()

    expect(estadoBanco.status).toBe("pago")
    expect(json.status).toBe("pago")
    expect(estadoBanco.recibo_enviado_em).toBeTruthy()
  })

  it("não reenvia o recibo depois de um PUT com snapshot antigo", async () => {
    await enviar(corpo())
    expect(envioMock).toHaveBeenCalledTimes(1)

    await enviar(corpo({ status: "pendente", pagoEm: undefined }))
    // A pessoa dá baixa de novo porque a tela mostrava "pendente".
    await enviar(corpo())

    expect(envioMock).toHaveBeenCalledTimes(1)
  })

  it("permite estornar o pagamento quando a reabertura é explícita", async () => {
    await enviar(corpo())
    expect(estadoBanco.status).toBe("pago")

    const res = await enviar(
      corpo({ status: "pendente", pagoEm: undefined, reabrirPagamento: true })
    )
    const json = await res.json()

    expect(estadoBanco.status).toBe("pendente")
    expect(json.status).toBe("pendente")
  })
})
