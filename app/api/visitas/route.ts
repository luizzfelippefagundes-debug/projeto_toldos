import { NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { getSql } from "@/lib/db"
import { garantirTabelaVisitasTecnicas } from "@/lib/migracoes"
import type { StatusVisitaTecnica, VisitaTecnica } from "@/lib/types"
import { mapearVisitaRow } from "@/lib/visitas"
import { notificarClienteVisitaMarcada } from "@/lib/visitas-notificacoes"

export async function GET(req: Request) {
  await garantirTabelaVisitasTecnicas()
  const { searchParams } = new URL(req.url)
  const inicio = searchParams.get("inicio")
  const fim = searchParams.get("fim")

  const sql = getSql()
  const rows =
    inicio && fim
      ? await sql`
          SELECT * FROM visitas_tecnicas
          WHERE data >= ${inicio} AND data <= ${fim}
          ORDER BY data ASC, horario ASC
        `
      : await sql`
          SELECT * FROM visitas_tecnicas
          ORDER BY data ASC, horario ASC
        `

  return NextResponse.json(rows.map(mapearVisitaRow))
}

export async function POST(req: Request) {
  await garantirTabelaVisitasTecnicas()
  const body = await req.json()

  const clienteNome = String(body.clienteNome ?? "").trim()
  const endereco = String(body.endereco ?? "").trim()
  const data = String(body.data ?? "").trim()
  const horario = String(body.horario ?? "").trim()

  if (!clienteNome || !endereco || !data || !horario) {
    return NextResponse.json(
      { erro: "Informe cliente, endereço, data e horário." },
      { status: 400 }
    )
  }

  const agora = new Date().toISOString()
  const visita: VisitaTecnica = {
    id: `vis-${randomUUID()}`,
    clienteId: body.clienteId ? String(body.clienteId).trim() : undefined,
    clienteNome,
    clienteTelefone: body.clienteTelefone ? String(body.clienteTelefone).trim() : undefined,
    endereco,
    data,
    horario,
    responsavel: body.responsavel ? String(body.responsavel).trim() : undefined,
    observacoes: body.observacoes ? String(body.observacoes).trim() : undefined,
    status: (body.status as StatusVisitaTecnica) || "agendada",
    criadoEm: agora,
    atualizadoEm: agora,
  }

  await getSql()`
    INSERT INTO visitas_tecnicas (
      id, cliente_id, cliente_nome, cliente_telefone, endereco,
      data, horario, responsavel, observacoes, status, criado_em, atualizado_em
    )
    VALUES (
      ${visita.id},
      ${visita.clienteId ?? null},
      ${visita.clienteNome},
      ${visita.clienteTelefone ?? null},
      ${visita.endereco},
      ${visita.data},
      ${visita.horario},
      ${visita.responsavel ?? null},
      ${visita.observacoes ?? null},
      ${visita.status},
      ${visita.criadoEm},
      ${visita.atualizadoEm}
    )
  `

  const notificarCliente = body.notificarCliente !== false
  let clienteNotificado = false
  if (notificarCliente && visita.clienteTelefone) {
    clienteNotificado = await notificarClienteVisitaMarcada(visita).catch(() => false)
  }

  return NextResponse.json({ ...visita, clienteNotificado }, { status: 201 })
}
