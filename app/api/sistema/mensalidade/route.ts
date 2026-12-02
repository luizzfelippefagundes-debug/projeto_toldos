import { NextRequest, NextResponse } from "next/server"
import { auth, clerkClient } from "@clerk/nextjs/server"
import { getSql } from "@/lib/db"
import { garantirTabelaMensalidadeSistema } from "@/lib/migracoes"
import {
  CONFIG_MENSALIDADE_PADRAO,
  ehPrestadorSistema,
  gerarCronogramaRecorrente,
  hojeISOBrasil,
  montarDataVencimento,
  rotuloCompetencia,
  type ConfigMensalidadeSistema,
  type MensalidadeSistemaItem,
} from "@/lib/mensalidade-sistema"

async function resolverSessao() {
  const { userId } = await auth()
  if (!userId) return { ok: false as const, status: 401, error: "Não autenticado" }

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const emails = user.emailAddresses.map((e) => e.emailAddress)
  const papelReal = (user.publicMetadata?.papel as string) || "dono"
  const podeGerenciar = ehPrestadorSistema({ userId, emails })

  if (papelReal === "operador" && !podeGerenciar) {
    return { ok: false as const, status: 403, error: "Acesso restrito ao administrador" }
  }

  return { ok: true as const, userId, podeGerenciar }
}

async function carregarOuCriarConfig(): Promise<ConfigMensalidadeSistema> {
  const sql = getSql()
  const rows = await sql`
    SELECT valor_mensal, dia_vencimento, chave_pix, favorecido, prestador_nome
    FROM sistema_mensalidade_config
    WHERE id = 'principal'
    LIMIT 1
  `

  if (rows.length === 0) {
    const agora = new Date().toISOString()
    await sql`
      INSERT INTO sistema_mensalidade_config (
        id, valor_mensal, dia_vencimento, chave_pix, favorecido, prestador_nome, atualizado_em
      ) VALUES (
        'principal',
        ${CONFIG_MENSALIDADE_PADRAO.valorMensal},
        ${CONFIG_MENSALIDADE_PADRAO.diaVencimento},
        ${CONFIG_MENSALIDADE_PADRAO.chavePix},
        ${CONFIG_MENSALIDADE_PADRAO.favorecido},
        ${CONFIG_MENSALIDADE_PADRAO.prestadorNome},
        ${agora}
      )
      ON CONFLICT (id) DO NOTHING
    `
    return { ...CONFIG_MENSALIDADE_PADRAO }
  }

  const r = rows[0]
  return {
    valorMensal: Number(r.valor_mensal) || CONFIG_MENSALIDADE_PADRAO.valorMensal,
    diaVencimento: Number(r.dia_vencimento) || CONFIG_MENSALIDADE_PADRAO.diaVencimento,
    chavePix: String(r.chave_pix || CONFIG_MENSALIDADE_PADRAO.chavePix),
    favorecido: String(r.favorecido || CONFIG_MENSALIDADE_PADRAO.favorecido),
    prestadorNome: String(r.prestador_nome || CONFIG_MENSALIDADE_PADRAO.prestadorNome),
  }
}

async function garantirProximasMensalidades(config: ConfigMensalidadeSistema) {
  const sql = getSql()
  const cronograma = gerarCronogramaRecorrente(config, hojeISOBrasil(), 12)
  const agora = new Date().toISOString()

  for (const item of cronograma) {
    await sql`
      INSERT INTO sistema_mensalidades (
        id, competencia, label, valor, vencimento, pago_em, forma_pagamento, observacao, criado_em
      ) VALUES (
        ${item.id},
        ${item.competencia},
        ${item.label},
        ${item.valor},
        ${item.vencimento},
        NULL,
        NULL,
        NULL,
        ${agora}
      )
      ON CONFLICT (competencia) DO NOTHING
    `
  }
}

async function listarMensalidades(): Promise<MensalidadeSistemaItem[]> {
  const sql = getSql()
  const rows = await sql`
    SELECT id, competencia, label, valor, vencimento, pago_em, forma_pagamento, observacao
    FROM sistema_mensalidades
    ORDER BY vencimento ASC
  `
  return rows.map((r: any) => ({
    id: String(r.id),
    competencia: String(r.competencia),
    label: String(r.label),
    valor: Number(r.valor) || 0,
    vencimento: String(r.vencimento).slice(0, 10),
    pagoEm: r.pago_em ? String(r.pago_em).slice(0, 10) : null,
    formaPagamento: r.forma_pagamento ? String(r.forma_pagamento) : "",
    observacao: r.observacao ? String(r.observacao) : "",
  }))
}

export async function GET() {
  try {
    const sessao = await resolverSessao()
    if (!sessao.ok) {
      return NextResponse.json({ error: sessao.error }, { status: sessao.status })
    }

    await garantirTabelaMensalidadeSistema()
    const config = await carregarOuCriarConfig()
    await garantirProximasMensalidades(config)
    const mensalidades = await listarMensalidades()

    return NextResponse.json(
      {
        config,
        mensalidades,
        podeGerenciar: sessao.podeGerenciar,
      },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    console.error("[mensalidade] erro no GET:", error)
    return NextResponse.json({ error: "Erro ao carregar mensalidades" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessao = await resolverSessao()
    if (!sessao.ok) {
      return NextResponse.json({ error: sessao.error }, { status: sessao.status })
    }
    if (!sessao.podeGerenciar) {
      return NextResponse.json(
        { error: "Somente o prestador do sistema pode registrar ou desfazer baixas." },
        { status: 403 }
      )
    }

    await garantirTabelaMensalidadeSistema()
    const sql = getSql()
    const body = await req.json().catch(() => ({}))
    const action = String(body.action || "")

    if (action === "pagar") {
      const id = String(body.id || "").trim()
      if (!id) return NextResponse.json({ error: "Mensalidade não informada" }, { status: 400 })
      const pagoEm = String(body.pagoEm || hojeISOBrasil()).slice(0, 10)
      const formaPagamento = String(body.formaPagamento || "PIX").trim()
      const observacao = body.observacao != null ? String(body.observacao).trim() : ""

      await sql`
        UPDATE sistema_mensalidades
        SET pago_em = ${pagoEm},
            forma_pagamento = ${formaPagamento},
            observacao = ${observacao || null}
        WHERE id = ${id}
      `
    } else if (action === "desfazer") {
      const id = String(body.id || "").trim()
      if (!id) return NextResponse.json({ error: "Mensalidade não informada" }, { status: 400 })

      await sql`
        UPDATE sistema_mensalidades
        SET pago_em = NULL,
            forma_pagamento = NULL,
            observacao = NULL
        WHERE id = ${id}
      `
    } else if (action === "adicionar_mes") {
      const competencia = String(body.competencia || "").trim() // YYYY-MM
      if (!/^\d{4}-\d{2}$/.test(competencia)) {
        return NextResponse.json({ error: "Competência inválida (use AAAA-MM)" }, { status: 400 })
      }
      const config = await carregarOuCriarConfig()
      const [ano, mes] = competencia.split("-").map(Number)
      const valor = Number(body.valor) > 0 ? Math.round(Number(body.valor) * 100) / 100 : config.valorMensal
      const vencimento = montarDataVencimento(ano, mes, config.diaVencimento)
      const label = rotuloCompetencia(ano, mes)
      const id = `mens-${competencia}`
      await sql`
        INSERT INTO sistema_mensalidades (
          id, competencia, label, valor, vencimento, pago_em, forma_pagamento, observacao, criado_em
        ) VALUES (
          ${id}, ${competencia}, ${label}, ${valor}, ${vencimento}, NULL, NULL, NULL, ${new Date().toISOString()}
        )
        ON CONFLICT (competencia) DO NOTHING
      `
    } else {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }

    const config = await carregarOuCriarConfig()
    const mensalidades = await listarMensalidades()
    return NextResponse.json({ ok: true, config, mensalidades, podeGerenciar: true })
  } catch (error) {
    console.error("[mensalidade] erro no POST:", error)
    return NextResponse.json({ error: "Erro ao atualizar mensalidade" }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const sessao = await resolverSessao()
    if (!sessao.ok) {
      return NextResponse.json({ error: sessao.error }, { status: sessao.status })
    }
    if (!sessao.podeGerenciar) {
      return NextResponse.json(
        { error: "Somente o prestador do sistema pode editar as configurações da mensalidade." },
        { status: 403 }
      )
    }

    await garantirTabelaMensalidadeSistema()
    const sql = getSql()
    const body = await req.json().catch(() => ({}))

    const valorMensal = Math.max(1, Math.round((Number(body.valorMensal) || 500) * 100) / 100)
    const diaVencimento = Math.max(1, Math.min(28, Math.round(Number(body.diaVencimento) || 20)))
    const chavePix = String(body.chavePix || CONFIG_MENSALIDADE_PADRAO.chavePix).trim()
    const favorecido = String(body.favorecido || CONFIG_MENSALIDADE_PADRAO.favorecido).trim()
    const prestadorNome = String(body.prestadorNome || CONFIG_MENSALIDADE_PADRAO.prestadorNome).trim()
    const atualizarEmAberto = body.atualizarEmAberto !== false

    const agora = new Date().toISOString()
    await sql`
      INSERT INTO sistema_mensalidade_config (
        id, valor_mensal, dia_vencimento, chave_pix, favorecido, prestador_nome, atualizado_em
      ) VALUES (
        'principal', ${valorMensal}, ${diaVencimento}, ${chavePix}, ${favorecido}, ${prestadorNome}, ${agora}
      )
      ON CONFLICT (id) DO UPDATE SET
        valor_mensal = EXCLUDED.valor_mensal,
        dia_vencimento = EXCLUDED.dia_vencimento,
        chave_pix = EXCLUDED.chave_pix,
        favorecido = EXCLUDED.favorecido,
        prestador_nome = EXCLUDED.prestador_nome,
        atualizado_em = EXCLUDED.atualizado_em
    `

    if (atualizarEmAberto) {
      const abertas = await sql`
        SELECT id, competencia FROM sistema_mensalidades WHERE pago_em IS NULL
      `
      for (const row of abertas as any[]) {
        const [ano, mes] = String(row.competencia).split("-").map(Number)
        if (!ano || !mes) continue
        const novoVenc = montarDataVencimento(ano, mes, diaVencimento)
        await sql`
          UPDATE sistema_mensalidades
          SET valor = ${valorMensal}, vencimento = ${novoVenc}
          WHERE id = ${row.id} AND pago_em IS NULL
        `
      }
    }

    const config = await carregarOuCriarConfig()
    await garantirProximasMensalidades(config)
    const mensalidades = await listarMensalidades()

    return NextResponse.json({ ok: true, config, mensalidades, podeGerenciar: true })
  } catch (error) {
    console.error("[mensalidade] erro no PUT:", error)
    return NextResponse.json({ error: "Erro ao salvar configurações" }, { status: 500 })
  }
}
