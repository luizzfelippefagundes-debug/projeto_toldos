import { getSql } from "./db"
import { garantirTabelaVisitasTecnicas } from "./migracoes"
import { enviarMensagemWhatsapp } from "./evolution-api"
import { registrarMensagemBot } from "./bot-registro"
import { obterTelefoneKaio } from "./notificacoes-producao"
import { formatarDataVisitaBr, linkGoogleMaps, mapearVisitaRow } from "./visitas"
import type { VisitaTecnica } from "./types"

function dataIsoSaoPaulo(offsetDias = 0): string {
  const agoraSp = new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })
  )
  agoraSp.setDate(agoraSp.getDate() + offsetDias)
  const ano = agoraSp.getFullYear()
  const mes = String(agoraSp.getMonth() + 1).padStart(2, "0")
  const dia = String(agoraSp.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

async function enviarERegistrar(params: {
  clienteId?: string | null
  clienteNome: string
  telefone: string
  texto: string
}): Promise<boolean> {
  const res = await enviarMensagemWhatsapp(params.telefone, params.texto)
  if (!res.ok) return false

  await registrarMensagemBot({
    clienteId: params.clienteId ?? null,
    clienteNome: params.clienteNome,
    telefone: params.telefone,
    texto: params.texto,
    origem: "lembrete",
    autor: "bot",
  }).catch((err) => console.error("[visitas] erro ao registrar msg bot:", err))

  return true
}

/** Envia confirmação imediata ao cliente quando a visita técnica é marcada. */
export async function notificarClienteVisitaMarcada(visita: VisitaTecnica): Promise<boolean> {
  if (!visita.clienteTelefone) return false

  const primeiroNome = visita.clienteNome.split(" ")[0] || visita.clienteNome
  const dataBr = formatarDataVisitaBr(visita.data)
  const texto = [
    `Olá, ${primeiroNome}! Sua visita técnica com a *Toldos Print* foi agendada com sucesso. 📅✅`,
    ``,
    `• *Data:* ${dataBr}`,
    `• *Horário:* ${visita.horario}`,
    `• *Local:* ${visita.endereco}`,
    visita.responsavel ? `• *Técnico/Responsável:* ${visita.responsavel}` : null,
    ``,
    `Um dia antes enviaremos um lembrete por aqui. Se precisar ajustar o horário, é só responder esta mensagem!`,
  ]
    .filter((linha) => linha !== null)
    .join("\n")

  return enviarERegistrar({
    clienteId: visita.clienteId,
    clienteNome: visita.clienteNome,
    telefone: visita.clienteTelefone,
    texto,
  })
}

function montarMensagemKaio(
  titulo: string,
  visita: VisitaTecnica
): string {
  const dataBr = formatarDataVisitaBr(visita.data)
  return [
    titulo,
    ``,
    `• *Cliente:* ${visita.clienteNome}`,
    visita.clienteTelefone ? `• *Telefone:* ${visita.clienteTelefone}` : null,
    `• *Data/Hora:* ${dataBr} às ${visita.horario}`,
    `• *Onde ir:* ${visita.endereco}`,
    visita.responsavel ? `• *Responsável:* ${visita.responsavel}` : null,
    visita.observacoes ? `• *Obs:* ${visita.observacoes}` : null,
    ``,
    `📍 Maps: ${linkGoogleMaps(visita.endereco)}`,
  ]
    .filter((linha) => linha !== null)
    .join("\n")
}

/**
 * Executa os lembretes diários de visitas técnicas (chamado pelo cron às 09h BRT):
 * - Cliente: 1 dia antes
 * - Kaio: 3 dias antes, 1 dia antes e no dia da visita
 */
export async function executarLembretesVisitasTecnicas(): Promise<{
  enviadosCliente: number
  enviadosKaio: number
}> {
  await garantirTabelaVisitasTecnicas()
  const sql = getSql()

  const hoje = dataIsoSaoPaulo(0)
  const amanha = dataIsoSaoPaulo(1)
  const em3Dias = dataIsoSaoPaulo(3)

  const rows = await sql`
    SELECT * FROM visitas_tecnicas
    WHERE status = 'agendada'
      AND data IN (${hoje}, ${amanha}, ${em3Dias})
    ORDER BY data ASC, horario ASC
  `

  if (rows.length === 0) {
    return { enviadosCliente: 0, enviadosKaio: 0 }
  }

  const telefoneKaio = await obterTelefoneKaio()
  const agoraIso = new Date().toISOString()
  let enviadosCliente = 0
  let enviadosKaio = 0

  for (const r of rows) {
    const visita = mapearVisitaRow(r)
    const dataBr = formatarDataVisitaBr(visita.data)

    // 1. Lembrete pro cliente (1 dia antes)
    if (
      visita.data === amanha &&
      visita.clienteTelefone &&
      !r.aviso_cliente_1d_em
    ) {
      const primeiroNome = visita.clienteNome.split(" ")[0] || visita.clienteNome
      const textoCliente = [
        `Oi, ${primeiroNome}! Passando para lembrar da sua visita técnica *amanhã (${dataBr}) às ${visita.horario}* com a *Toldos Print*. 📅`,
        ``,
        `📍 *Endereço:* ${visita.endereco}`,
        ``,
        `Qualquer imprevisto ou necessidade de reagendar, é só nos avisar por aqui!`,
      ].join("\n")

      const ok = await enviarERegistrar({
        clienteId: visita.clienteId,
        clienteNome: visita.clienteNome,
        telefone: visita.clienteTelefone,
        texto: textoCliente,
      })
      if (ok) {
        await sql`UPDATE visitas_tecnicas SET aviso_cliente_1d_em = ${agoraIso} WHERE id = ${visita.id}`
        enviadosCliente++
      }
    }

    // 2. Lembretes pro Kaio (3 dias antes, 1 dia antes, e no dia)
    if (!telefoneKaio) continue

    if (visita.data === em3Dias && !r.aviso_kaio_3d_em) {
      const texto = montarMensagemKaio(
        `📅 *Visita técnica daqui 3 dias (${dataBr})*`,
        visita
      )
      const res = await enviarMensagemWhatsapp(telefoneKaio, texto)
      if (res.ok) {
        await sql`UPDATE visitas_tecnicas SET aviso_kaio_3d_em = ${agoraIso} WHERE id = ${visita.id}`
        enviadosKaio++
      }
    }

    if (visita.data === amanha && !r.aviso_kaio_1d_em) {
      const texto = montarMensagemKaio(
        `⏰ *Lembrete: visita técnica AMANHÃ (${dataBr})*`,
        visita
      )
      const res = await enviarMensagemWhatsapp(telefoneKaio, texto)
      if (res.ok) {
        await sql`UPDATE visitas_tecnicas SET aviso_kaio_1d_em = ${agoraIso} WHERE id = ${visita.id}`
        enviadosKaio++
      }
    }

    if (visita.data === hoje && !r.aviso_kaio_hoje_em) {
      const texto = montarMensagemKaio(
        `🚗 *Visita técnica HOJE às ${visita.horario}*`,
        visita
      )
      const res = await enviarMensagemWhatsapp(telefoneKaio, texto)
      if (res.ok) {
        await sql`UPDATE visitas_tecnicas SET aviso_kaio_hoje_em = ${agoraIso} WHERE id = ${visita.id}`
        enviadosKaio++
      }
    }
  }

  return { enviadosCliente, enviadosKaio }
}
