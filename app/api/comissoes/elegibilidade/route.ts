import { NextRequest, NextResponse } from "next/server"
import { auth, clerkClient } from "@clerk/nextjs/server"
import { getSql } from "@/lib/db"
import { garantirColunasRh } from "@/lib/migracoes"

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    const clerk = await clerkClient()
    const user = await clerk.users.getUser(userId)
    const papelReal = (user.publicMetadata?.papel as string) || "dono"

    if (papelReal !== "dono") {
      return NextResponse.json({ error: "Acesso restrito ao administrador" }, { status: 403 })
    }

    await garantirColunasRh()
    const sql = getSql()

    // 1. Obter lista de usuários da empresa pelo Clerk
    const clerkUsersResponse = await clerk.users.getUserList({ limit: 100 })
    const usuarios = clerkUsersResponse.data.map((u) => {
      const nomeCompleto =
        [u.firstName, u.lastName].filter(Boolean).join(" ") ||
        u.username ||
        u.emailAddresses[0]?.emailAddress ||
        "Colaborador"
      return {
        id: u.id,
        nome: nomeCompleto,
        email: u.emailAddresses[0]?.emailAddress ?? null,
        papel: (u.publicMetadata?.papel as string) || "operador",
        imagemUrl: u.imageUrl,
      }
    })

    // 2. Obter configurações salvas no banco
    const configs = await sql`
      SELECT
        id,
        colaborador_nome,
        colaborador_id,
        recebe_bonus,
        comissao_padrao_percent,
        salario_fixo,
        periodicidade_fixo,
        cargo,
        cpf,
        chave_pix,
        na_folha
      FROM configuracao_bonus_colaboradores
    `

    const mapaConfigs = new Map<string, any>()
    configs.forEach((c: any) => {
      mapaConfigs.set(String(c.colaborador_nome || "").toLowerCase().trim(), c)
    })

    const chavesUsadas = new Set<string>()

    // 3. Montar lista mesclada (Clerk + configurações RH salvas)
    const elegibilidade = usuarios.map((u) => {
      const chave = u.nome.toLowerCase().trim()
      chavesUsadas.add(chave)
      const configSalva = mapaConfigs.get(chave)
      const recebeBonus = configSalva ? Boolean(configSalva.recebe_bonus) : u.papel !== "dono"
      const salarioFixo = configSalva ? Number(configSalva.salario_fixo) || 0 : 0
      const naFolha =
        configSalva && configSalva.na_folha !== null && configSalva.na_folha !== undefined
          ? Boolean(configSalva.na_folha)
          : recebeBonus || salarioFixo > 0
      return {
        colaborador_id: u.id,
        colaborador_nome: u.nome,
        email: u.email as string | null,
        papel: u.papel,
        imagemUrl: u.imagemUrl,
        recebe_bonus: recebeBonus,
        comissao_padrao_percent: configSalva ? Number(configSalva.comissao_padrao_percent) : 2.0,
        salario_fixo: salarioFixo,
        periodicidade_fixo: (configSalva?.periodicidade_fixo as string) || "mensal",
        cargo: (configSalva?.cargo as string) || "",
        cpf: (configSalva?.cpf as string) || "",
        chave_pix: (configSalva?.chave_pix as string) || "",
        na_folha: naFolha,
      }
    })

    // Incluir colaboradores cadastrados manualmente no RH (sem login no Clerk)
    for (const c of configs as any[]) {
      const chave = String(c.colaborador_nome || "").toLowerCase().trim()
      if (!chave || chavesUsadas.has(chave)) continue
      const recebeBonus = Boolean(c.recebe_bonus)
      const salarioFixo = Number(c.salario_fixo) || 0
      const naFolha =
        c.na_folha !== null && c.na_folha !== undefined
          ? Boolean(c.na_folha)
          : recebeBonus || salarioFixo > 0
      elegibilidade.push({
        colaborador_id: String(c.colaborador_id || c.id),
        colaborador_nome: String(c.colaborador_nome),
        email: null as string | null,
        papel: "operador",
        imagemUrl: "",
        recebe_bonus: recebeBonus,
        comissao_padrao_percent: Number(c.comissao_padrao_percent) || 2.0,
        salario_fixo: salarioFixo,
        periodicidade_fixo: (c.periodicidade_fixo as string) || "mensal",
        cargo: (c.cargo as string) || "",
        cpf: (c.cpf as string) || "",
        chave_pix: (c.chave_pix as string) || "",
        na_folha: naFolha,
      })
    }

    return NextResponse.json({ elegibilidade }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("Erro ao buscar elegibilidade de bônus e RH:", error)
    return NextResponse.json({ error: "Erro ao buscar configurações" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    const clerk = await clerkClient()
    const user = await clerk.users.getUser(userId)
    const papelReal = (user.publicMetadata?.papel as string) || "dono"

    if (papelReal !== "dono") {
      return NextResponse.json({ error: "Apenas o dono pode alterar regras de RH e bônus" }, { status: 403 })
    }

    const body = await request.json()
    const { colaboradores } = body

    if (!Array.isArray(colaboradores)) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 })
    }

    await garantirColunasRh()
    const sql = getSql()

    for (const c of colaboradores) {
      const nomeLimpo = String(c.colaborador_nome || "").trim()
      if (!nomeLimpo) continue
      const id = `cfg-${nomeLimpo.toLowerCase().replace(/[^a-z0-9]/g, "-")}`
      const recebeBonus = Boolean(c.recebe_bonus)
      const percent = Number(c.comissao_padrao_percent) || 2.0
      const salarioFixo = Math.max(0, Math.round((Number(c.salario_fixo) || 0) * 100) / 100)
      const periodicidade = ["semanal", "quinzenal", "mensal"].includes(c.periodicidade_fixo)
        ? c.periodicidade_fixo
        : "mensal"
      const cargo = c.cargo != null ? String(c.cargo).trim() : null
      const cpf = c.cpf != null ? String(c.cpf).trim() : null
      const chavePix = c.chave_pix != null ? String(c.chave_pix).trim() : null
      const naFolha = c.na_folha !== undefined ? Boolean(c.na_folha) : null

      await sql`
        INSERT INTO configuracao_bonus_colaboradores (
          id, colaborador_nome, colaborador_id, recebe_bonus, comissao_padrao_percent,
          salario_fixo, periodicidade_fixo, cargo, cpf, chave_pix, na_folha, atualizado_em
        ) VALUES (
          ${id}, ${nomeLimpo}, ${c.colaborador_id ?? null}, ${recebeBonus}, ${percent},
          ${salarioFixo}, ${periodicidade}, ${cargo}, ${cpf}, ${chavePix}, ${naFolha}, NOW()
        )
        ON CONFLICT (colaborador_nome) DO UPDATE SET
          recebe_bonus = EXCLUDED.recebe_bonus,
          comissao_padrao_percent = EXCLUDED.comissao_padrao_percent,
          colaborador_id = COALESCE(EXCLUDED.colaborador_id, configuracao_bonus_colaboradores.colaborador_id),
          salario_fixo = EXCLUDED.salario_fixo,
          periodicidade_fixo = EXCLUDED.periodicidade_fixo,
          cargo = EXCLUDED.cargo,
          cpf = EXCLUDED.cpf,
          chave_pix = EXCLUDED.chave_pix,
          na_folha = COALESCE(EXCLUDED.na_folha, configuracao_bonus_colaboradores.na_folha),
          atualizado_em = NOW()
      `
    }

    return NextResponse.json({ ok: true, mensagem: "Configurações de RH e bônus atualizadas com sucesso!" })
  } catch (error) {
    console.error("Erro ao salvar elegibilidade de bônus e RH:", error)
    return NextResponse.json({ error: "Erro ao salvar configurações" }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    const clerk = await clerkClient()
    const user = await clerk.users.getUser(userId)
    const papelReal = (user.publicMetadata?.papel as string) || "dono"

    if (papelReal !== "dono") {
      return NextResponse.json({ error: "Apenas o dono pode alterar salários e dados de RH" }, { status: 403 })
    }

    const c = await request.json()
    const nomeLimpo = String(c.colaborador_nome || "").trim()
    if (!nomeLimpo) {
      return NextResponse.json({ error: "Nome do colaborador obrigatório" }, { status: 400 })
    }

    await garantirColunasRh()
    const sql = getSql()

    const id = `cfg-${nomeLimpo.toLowerCase().replace(/[^a-z0-9]/g, "-")}`
    const recebeBonus = c.recebe_bonus !== undefined ? Boolean(c.recebe_bonus) : true
    const percent = Number(c.comissao_padrao_percent) || 2.0
    const salarioFixo = Math.max(0, Math.round((Number(c.salario_fixo) || 0) * 100) / 100)
    const periodicidade = ["semanal", "quinzenal", "mensal"].includes(c.periodicidade_fixo)
      ? c.periodicidade_fixo
      : "mensal"
    const cargo = c.cargo != null ? String(c.cargo).trim() : null
    const cpf = c.cpf != null ? String(c.cpf).trim() : null
    const chavePix = c.chave_pix != null ? String(c.chave_pix).trim() : null
    const naFolha = c.na_folha !== undefined ? Boolean(c.na_folha) : true

    await sql`
      INSERT INTO configuracao_bonus_colaboradores (
        id, colaborador_nome, colaborador_id, recebe_bonus, comissao_padrao_percent,
        salario_fixo, periodicidade_fixo, cargo, cpf, chave_pix, na_folha, atualizado_em
      ) VALUES (
        ${id}, ${nomeLimpo}, ${c.colaborador_id ?? null}, ${recebeBonus}, ${percent},
        ${salarioFixo}, ${periodicidade}, ${cargo}, ${cpf}, ${chavePix}, ${naFolha}, NOW()
      )
      ON CONFLICT (colaborador_nome) DO UPDATE SET
        salario_fixo = EXCLUDED.salario_fixo,
        periodicidade_fixo = EXCLUDED.periodicidade_fixo,
        cargo = EXCLUDED.cargo,
        cpf = EXCLUDED.cpf,
        chave_pix = EXCLUDED.chave_pix,
        na_folha = EXCLUDED.na_folha,
        colaborador_id = COALESCE(EXCLUDED.colaborador_id, configuracao_bonus_colaboradores.colaborador_id),
        atualizado_em = NOW()
    `

    return NextResponse.json({
      ok: true,
      mensagem: `Ficha de RH de ${nomeLimpo} salva com sucesso!`,
      colaborador: {
        colaborador_nome: nomeLimpo,
        salario_fixo: salarioFixo,
        periodicidade_fixo: periodicidade,
        cargo: cargo || "",
        cpf: cpf || "",
        chave_pix: chavePix || "",
      },
    })
  } catch (error) {
    console.error("Erro ao atualizar ficha de RH:", error)
    return NextResponse.json({ error: "Erro ao salvar ficha de RH" }, { status: 500 })
  }
}
