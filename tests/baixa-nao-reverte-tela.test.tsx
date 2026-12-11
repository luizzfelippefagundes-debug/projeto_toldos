import type { PropsWithChildren } from "react"
import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DataProvider, useData } from "@/context/data-context"

// Lado da tela do mesmo caso do orçamento #10028: editar uma parcela não pode
// carregar junto o status que ela tinha quando a tela carregou.

const parcela = (id: string, status: "pendente" | "pago") => ({
  id,
  descricao: `Orçamento #10028 — ${id}`,
  tipo: "receita",
  categoria: "Orçamento",
  valor: 1727.8,
  vencimento: "2026-11-23T00:00:00.000Z",
  status,
  origem: "orcamento",
  origemId: "orc-abg29u5p",
  criadoEm: "2026-11-16T00:00:00.000Z",
})

afterEach(() => vi.unstubAllGlobals())

function montar(lancamentos: unknown[], puts: { url: string; body: any }[]) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      puts.push({ url, body: JSON.parse(String(init.body)) })
      return Response.json({})
    }
    return Response.json(url === "/api/lancamentos" ? lancamentos : [])
  })
  return renderHook(() => useData(), {
    wrapper: ({ children }: PropsWithChildren) => <DataProvider>{children}</DataProvider>,
  })
}

describe("a tela não reenvia o status antigo do lançamento", () => {
  it("ajustar o valor de uma parcela não manda status nem pagoEm", async () => {
    const puts: { url: string; body: any }[] = []
    const { result } = montar([parcela("entrada", "pago"), parcela("restante", "pendente")], puts)
    await waitFor(() => expect(result.current.lancamentos.length).toBe(2))

    await act(async () => {
      result.current.updateLancamento("restante", { valor: 900 })
    })

    await waitFor(() => expect(puts.length).toBe(1))
    expect(puts[0].body.valor).toBe(900)
    expect(puts[0].body.status).toBe("pendente")
    expect(puts[0].body.reabrirPagamento).toBeUndefined()
  })

  it("editar uma parcela já paga mantém o pagamento no que vai para o servidor", async () => {
    const puts: { url: string; body: any }[] = []
    const { result } = montar([parcela("entrada", "pago")], puts)
    await waitFor(() => expect(result.current.lancamentos.length).toBe(1))

    await act(async () => {
      result.current.updateLancamento("entrada", { valor: 50 })
    })

    await waitFor(() => expect(puts.length).toBe(1))
    expect(puts[0].body.status).toBe("pago")
    expect(puts[0].body.reabrirPagamento).toBeUndefined()
  })

  it("desmarcar o pagamento na mão pede a reabertura de forma explícita", async () => {
    const puts: { url: string; body: any }[] = []
    const { result } = montar([parcela("entrada", "pago")], puts)
    await waitFor(() => expect(result.current.lancamentos.length).toBe(1))

    await act(async () => {
      result.current.marcarLancamentoStatus("entrada", "pendente")
    })

    await waitFor(() => expect(puts.length).toBe(1))
    expect(puts[0].body.status).toBe("pendente")
    expect(puts[0].body.reabrirPagamento).toBe(true)
  })

  it("marcar como pago não pede reabertura", async () => {
    const puts: { url: string; body: any }[] = []
    const { result } = montar([parcela("restante", "pendente")], puts)
    await waitFor(() => expect(result.current.lancamentos.length).toBe(1))

    await act(async () => {
      result.current.marcarLancamentoStatus("restante", "pago")
    })

    await waitFor(() => expect(puts.length).toBe(1))
    expect(puts[0].body.status).toBe("pago")
    expect(puts[0].body.reabrirPagamento).toBeUndefined()
  })
})
