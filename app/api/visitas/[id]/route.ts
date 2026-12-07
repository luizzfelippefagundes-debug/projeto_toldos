import { NextResponse } from "next/server"
import { getSql } from "@/lib/db"
import { garantirTabelaVisitasTecnicas } from "@/lib/migracoes"
import type { StatusVisitaTecnica, VisitaTecnica } from "@/lib/types"
import { mapearVisitaRow } from "@/lib/visitas"

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await garantirTabelaVisitasTecnicas()
  const { id } = await context.params
  const body = await req.json()
  const sql = getSql()

  const existentes = await sql`SELECT * FROM visitas_tecnicas WHERE id = ${id} LIMIT 1`
  if (existentes.length === 0) {
    return NextResponse.json({ erro: "Visita não encontrada" }, { status: 404 })
  }

  const atual = mapearVisitaRow(existentes[0])
  const clienteNome =
    body.clienteNome !== undefined ? String(body.clienteNome).trim() : atual.clienteNome
  const endereco =
    body.endereco !== undefined ? String(body.endereco).trim() : atual.endereco
  const data = body.data !== undefined ? String(body.data).trim() : atual.data
  const horario =
    body.horario !== undefined ? String(body.horario).trim() : atual.horario

  if (!clienteNome || !endereco || !data || !horario) {
    return NextResponse.json(
      { erro: "Cliente, endereço, data e horário são obrigatórios." },
      { status: 400 }
    )
  }

  const atualizado: VisitaTecnica = {
    ...atual,
    clienteId:
      body.clienteId !== undefined
        ? body.clienteId
          ? String(body.clienteId).trim()
          : undefined
        : atual.clienteId,
    clienteNome,
    clienteTelefone:
      body.clienteTelefone !== undefined
        ? body.clienteTelefone
          ? String(body.clienteTelefone).trim()
          : undefined
        : atual.clienteTelefone,
    endereco,
    data,
    horario,
    responsavel:
      body.responsavel !== undefined
        ? body.responsavel
          ? String(body.responsavel).trim()
          : undefined
        : atual.responsavel,
    observacoes:
      body.observacoes !== undefined
        ? body.observacoes
          ? String(body.observacoes).trim()
          : undefined
        : atual.observacoes,
    status: (body.status as StatusVisitaTecnica | undefined) ?? atual.status,
    atualizadoEm: new Date().toISOString(),
  }

  await sql`
    UPDATE visitas_tecnicas
    SET
      cliente_id = ${atualizado.clienteId ?? null},
      cliente_nome = ${atualizado.clienteNome},
      cliente_telefone = ${atualizado.clienteTelefone ?? null},
      endereco = ${atualizado.endereco},
      data = ${atualizado.data},
      horario = ${atualizado.horario},
      responsavel = ${atualizado.responsavel ?? null},
      observacoes = ${atualizado.observacoes ?? null},
      status = ${atualizado.status},
      atualizado_em = ${atualizado.atualizadoEm}
    WHERE id = ${id}
  `

  return NextResponse.json(atualizado)
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await garantirTabelaVisitasTecnicas()
  const { id } = await context.params
  const sql = getSql()
  await sql`DELETE FROM visitas_tecnicas WHERE id = ${id}`
  return NextResponse.json({ ok: true })
}
