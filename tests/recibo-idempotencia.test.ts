import { describe, it, expect, vi, beforeEach } from "vitest"

const envioMock = vi.fn(async (..._args: unknown[]) => ({ ok: true }))
const estadoBanco = {
  id: "lan-teste-1",
  status: "pendente",
  recibo_enviado_em: null as string | null,
  cliente_id: "cli-1",
  valor: 100,
  descricao: "Orçamento #10066 — LOJA TESTE",
  origem: "orcamento",
  origem_id: null as string | null,
  parcela: null as string | null,
  forma_pagamento: "pix",
  pago_em: new Date().toISOString(),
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
        // Ordem dos parâmetros do CASE da query: 5 manterPagamento, 6 status.
        const manterPagamento = values[5] === true
        if (!(manterPagamento && statusAnterior === "pago")) {
          estadoBanco.status = String(values[6])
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
      if (q.includes("SET recibo_enviado_em =") && q.includes("WHERE id =") && q.includes("recibo_enviado_em IS NULL")) {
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
        return [{ nome: "LOJA TESTE", telefone: "27999999999" }]
      }
      if (q.includes("SELECT nome FROM clientes")) {
        return [{ nome: "LOJA TESTE" }]
      }
      return []
    }
  },
}))

import { PUT } from "@/app/api/lancamentos/[id]/route"
import { enviarReciboLancamento } from "@/lib/recibo-whatsapp"

describe("Idempotência do envio de recibo em PDF no WhatsApp", () => {
  beforeEach(() => {
    envioMock.mockClear()
    estadoBanco.status = "pendente"
    estadoBanco.recibo_enviado_em = null
  })

  it("envia apenas 1 recibo mesmo se chegarem 2 PUTs e um clique manual logo em seguida", async () => {
    const bodyBase = {
      id: "lan-teste-1",
      descricao: "Orçamento #10066 — LOJA TESTE",
      tipo: "receita",
      categoria: "Vendas",
      valor: 100,
      vencimento: "2026-12-02",
      status: "pago",
      pagoEm: new Date().toISOString(),
      origem: "manual",
      origemId: null,
      criadoEm: new Date().toISOString(),
      clienteId: "cli-1",
      formaPagamento: "pix",
    }

    const req1 = new Request("http://localhost/api/lancamentos/lan-teste-1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyBase),
    })
    const res1 = await PUT(req1, { params: Promise.resolve({ id: "lan-teste-1" }) })
    const json1 = await res1.json()
    expect(json1.reciboWhatsapp?.ok).toBe(true)
    expect(json1.reciboEnviadoEm).toBeTruthy()
    expect(envioMock).toHaveBeenCalledTimes(1)

    // 2º PUT duplicado (ex: duplo clique ou re-render)
    const req2 = new Request("http://localhost/api/lancamentos/lan-teste-1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyBase),
    })
    await PUT(req2, { params: Promise.resolve({ id: "lan-teste-1" }) })
    expect(envioMock).toHaveBeenCalledTimes(1)

    // Clique manual logo em seguida (< 2 min) não duplica
    const manual = await enviarReciboLancamento("lan-teste-1")
    expect(manual.ok).toBe(true)
    if (manual.ok) expect(manual.jaEnviadoRecentemente).toBe(true)
    expect(envioMock).toHaveBeenCalledTimes(1)
  })

  it("não envia recibo extra quando suprimirReciboAutomatico=true (quitação integral)", async () => {
    const req = new Request("http://localhost/api/lancamentos/lan-teste-1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "lan-teste-1",
        descricao: "Orçamento #10066 — Entrada",
        tipo: "receita",
        categoria: "Vendas",
        valor: 50,
        vencimento: "2026-12-02",
        status: "pago",
        pagoEm: new Date().toISOString(),
        origem: "orcamento",
        origemId: "orc-1",
        criadoEm: new Date().toISOString(),
        clienteId: "cli-1",
        suprimirReciboAutomatico: true,
      }),
    })

    const res = await PUT(req, { params: Promise.resolve({ id: "lan-teste-1" }) })
    const json = await res.json()
    expect(json.reciboWhatsapp).toBeUndefined()
    expect(envioMock).toHaveBeenCalledTimes(0)
  })
})
