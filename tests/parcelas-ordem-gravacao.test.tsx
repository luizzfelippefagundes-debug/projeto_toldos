import type { PropsWithChildren } from "react"
import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DataProvider, useData } from "@/context/data-context"

const parcela = (id: string) => ({
  id,
  descricao: id,
  tipo: "receita",
  categoria: "Orçamento",
  valor: 100,
  vencimento: "2026-12-03T00:00:00.000Z",
  status: "pendente",
  origem: "orcamento",
  origemId: "orc-1",
  criadoEm: "2026-12-01T00:00:00.000Z",
})

afterEach(() => vi.unstubAllGlobals())

describe("gravação das parcelas de um orçamento", () => {
  it("só manda a segunda parcela depois que a primeira foi salva", async () => {
    const puts: string[] = []
    let liberar = () => {}
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts.push(url)
        if (puts.length === 1) await new Promise<void>((r) => (liberar = r))
        return Response.json({})
      }
      return Response.json(url === "/api/lancamentos" ? [parcela("a"), parcela("b")] : [])
    })

    const { result } = renderHook(() => useData(), {
      wrapper: ({ children }: PropsWithChildren) => <DataProvider>{children}</DataProvider>,
    })
    await waitFor(() => expect(result.current.lancamentos.length).toBe(2))
    const [a, b] = result.current.lancamentos

    await act(async () => {
      result.current.updateLancamento(a.id, { ...a, valor: 50 })
      result.current.updateLancamento(b.id, { ...b, status: "pago" })
    })
    expect(puts).toEqual(["/api/lancamentos/a"])

    await act(async () => liberar())
    await waitFor(() => expect(puts).toEqual(["/api/lancamentos/a", "/api/lancamentos/b"]))
  })
})
