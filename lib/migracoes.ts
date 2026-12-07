import { getSql } from "./db"

let orcamentosProntos = false
let lancamentosProntos = false
let conversasBotProntas = false
let assinaturasOsProntas = false
let clientesCpfPronto = false
let pedidosRapidosProntos = false
let rhContrachequePronto = false
let mensalidadeSistemaPronta = false
let visitasTecnicasProntas = false

// Colunas novas em tabelas que já existem em produção. Também estão em
// scripts/migrate.sql; rodar aqui (uma vez por instância) evita depender de
// alguém aplicar a migração à mão antes do deploy.
export async function garantirColunasOrcamentos() {
  if (orcamentosProntos) return
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS retorno JSONB`
  // Preenchido ao emitir a OS (quadro de Produção) — repetido aqui porque
  // é usado também pelo bot do WhatsApp pra informar o status ao cliente.
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS status_producao TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS os_emitida_em TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS arte_url TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS arte_aprovada_em TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS observacao TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS mp_payment_id TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS pix_copia_cola TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS pix_qr_code_base64 TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS pago_em TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS origem TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS foto_pronto_url TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS comissao_percent NUMERIC`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS link_pagamento TEXT`
  await getSql()`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS mp_preference_id TEXT`
  orcamentosProntos = true
}

export async function garantirColunasPedidosRapidos() {
  if (pedidosRapidosProntos) return
  await getSql()`ALTER TABLE pedidos_rapidos ADD COLUMN IF NOT EXISTS arte_url TEXT`
  await getSql()`ALTER TABLE pedidos_rapidos ADD COLUMN IF NOT EXISTS arte_aprovada_em TEXT`
  await getSql()`ALTER TABLE pedidos_rapidos ADD COLUMN IF NOT EXISTS foto_pronto_url TEXT`
  pedidosRapidosProntos = true
}

export async function garantirColunasLancamentos() {
  if (lancamentosProntos) return
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS parcela TEXT`
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS pessoal BOOLEAN NOT NULL DEFAULT FALSE`
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS despesa_fixa BOOLEAN NOT NULL DEFAULT FALSE`
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS observacoes TEXT`
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS pix_copia_cola TEXT`
  await getSql()`ALTER TABLE lancamentos_financeiros ADD COLUMN IF NOT EXISTS recibo_enviado_em TEXT`
  lancamentosProntos = true
}

// Estado da conversa do bot do WhatsApp, por telefone (negócio único, sem
// coluna de instância/tenant). Ver lib/bot-conversa.ts.
export async function garantirTabelaAssinaturasOs() {
  if (assinaturasOsProntas) return
  await getSql()`
    CREATE TABLE IF NOT EXISTS assinaturas_os (
      id TEXT PRIMARY KEY,
      orcamento_id TEXT NOT NULL,
      assinado_em TEXT,
      assinatura_data TEXT,
      ip_assinante TEXT,
      pdf_url TEXT,
      criado_em TEXT NOT NULL,
      expira_em TEXT NOT NULL
    )
  `
  await getSql()`ALTER TABLE assinaturas_os ADD COLUMN IF NOT EXISTS pdf_url TEXT`
  await getSql()`ALTER TABLE assinaturas_os ADD COLUMN IF NOT EXISTS documento_assinante TEXT`
  assinaturasOsProntas = true
}

export async function garantirCpfClientes() {
  if (clientesCpfPronto) return
  await getSql()`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS cpf TEXT`
  await getSql()`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS origem TEXT`
  clientesCpfPronto = true
}

export async function garantirTabelaConversasBot() {
  if (conversasBotProntas) return
  await getSql()`
    CREATE TABLE IF NOT EXISTS conversas_bot (
      id TEXT PRIMARY KEY,
      telefone TEXT NOT NULL UNIQUE,
      cliente_id TEXT,
      nome_temp TEXT,
      local_temp TEXT,
      historico TEXT NOT NULL DEFAULT '[]',
      transferido_em TEXT,
      processando_desde TEXT,
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    )
  `
  conversasBotProntas = true
}

export async function garantirColunasRh() {
  if (rhContrachequePronto) return
  const sql = getSql()
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS salario_fixo NUMERIC DEFAULT 0`
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS periodicidade_fixo TEXT DEFAULT 'mensal'`
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS cargo TEXT`
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS cpf TEXT`
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS chave_pix TEXT`
  await sql`ALTER TABLE configuracao_bonus_colaboradores ADD COLUMN IF NOT EXISTS na_folha BOOLEAN`

  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS tipo_recibo TEXT DEFAULT 'comissao'`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS valor_fixo NUMERIC DEFAULT 0`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS valor_comissoes NUMERIC DEFAULT 0`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS outros_acrescimos NUMERIC DEFAULT 0`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS descricao_acrescimos TEXT`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS descontos NUMERIC DEFAULT 0`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS descricao_descontos TEXT`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS referencia_periodo TEXT`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS cargo_colaborador TEXT`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS cpf_colaborador TEXT`
  await sql`ALTER TABLE recibos_comissao ADD COLUMN IF NOT EXISTS periodicidade_fixo TEXT`
  rhContrachequePronto = true
}

export async function garantirTabelaMensalidadeSistema() {
  if (mensalidadeSistemaPronta) return
  const sql = getSql()
  await sql`
    CREATE TABLE IF NOT EXISTS sistema_mensalidade_config (
      id TEXT PRIMARY KEY,
      valor_mensal NUMERIC NOT NULL DEFAULT 500,
      dia_vencimento INTEGER NOT NULL DEFAULT 20,
      chave_pix TEXT NOT NULL DEFAULT 'luizfelippefagundes06@gmail.com',
      favorecido TEXT NOT NULL DEFAULT 'Luiz Felippe Silva Fagundes',
      prestador_nome TEXT NOT NULL DEFAULT 'Noroeste Sistemas',
      atualizado_em TEXT NOT NULL
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS sistema_mensalidades (
      id TEXT PRIMARY KEY,
      competencia TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      valor NUMERIC NOT NULL DEFAULT 500,
      vencimento TEXT NOT NULL,
      pago_em TEXT,
      forma_pagamento TEXT,
      observacao TEXT,
      criado_em TEXT NOT NULL
    )
  `
  mensalidadeSistemaPronta = true
}

export async function garantirTabelaVisitasTecnicas() {
  if (visitasTecnicasProntas) return
  const sql = getSql()
  await sql`
    CREATE TABLE IF NOT EXISTS visitas_tecnicas (
      id TEXT PRIMARY KEY,
      cliente_id TEXT,
      cliente_nome TEXT NOT NULL,
      cliente_telefone TEXT,
      endereco TEXT NOT NULL,
      data TEXT NOT NULL,
      horario TEXT NOT NULL,
      responsavel TEXT,
      observacoes TEXT,
      status TEXT NOT NULL DEFAULT 'agendada',
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    )
  `
  await sql`ALTER TABLE visitas_tecnicas ADD COLUMN IF NOT EXISTS aviso_cliente_1d_em TEXT`
  await sql`ALTER TABLE visitas_tecnicas ADD COLUMN IF NOT EXISTS aviso_kaio_3d_em TEXT`
  await sql`ALTER TABLE visitas_tecnicas ADD COLUMN IF NOT EXISTS aviso_kaio_1d_em TEXT`
  await sql`ALTER TABLE visitas_tecnicas ADD COLUMN IF NOT EXISTS aviso_kaio_hoje_em TEXT`
  visitasTecnicasProntas = true
}
