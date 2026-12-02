import { enviarMensagemWhatsapp, resolverNumero } from "./evolution-api"
import { obterTelefoneKaio } from "./notificacoes-producao"
import { getOuCriarConversa, atualizarConversa } from "./bot-conversa"
import { registrarMensagemBot } from "./bot-registro"
import {
  linkOrcamentoLoja,
  mensagemClienteOrcamentoSite,
  mensagemNovoOrcamentoLoja,
  type PedidoLoja,
} from "./loja-orcamento"

const TEMPO_MAXIMO_MS = 10_000

// Avisa o Kaio no WhatsApp que chegou um orçamento novo pelo site. Nunca
// lança erro: o pedido do cliente já foi gravado e não pode falhar por causa
// do aviso (Evolution fora do ar, número errado etc.).
export async function avisarKaioNovoOrcamentoLoja(
  pedido: PedidoLoja,
  orc: { id: string; numeroFormatado: string }
): Promise<boolean> {
  try {
    const telefone = await obterTelefoneKaio()
    const texto = mensagemNovoOrcamentoLoja(pedido, {
      numeroFormatado: orc.numeroFormatado,
      link: linkOrcamentoLoja(process.env.NEXT_PUBLIC_APP_URL, orc.id),
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const limite = new Promise<{ ok: false }>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false }), TEMPO_MAXIMO_MS)
    })
    const r = await Promise.race([enviarMensagemWhatsapp(telefone, texto), limite]).finally(() => clearTimeout(timer))
    if (!r.ok) console.warn("[loja] aviso de orçamento novo ao Kaio não foi enviado", orc.numeroFormatado)
    return r.ok
  } catch (err) {
    console.error("[loja] erro ao avisar o Kaio do orçamento novo:", err)
    return false
  }
}

// O robô envia o resumo completo do orçamento direto para o WhatsApp do cliente
// e registra a mensagem na Central do Bot, para que quando o cliente responder
// o robô e a equipe já tenham todo o contexto da conversa.
export async function iniciarBotOrcamentoSite(
  pedido: PedidoLoja,
  orc: { id: string; numeroFormatado: string; clienteId: string }
): Promise<boolean> {
  try {
    const telefone = resolverNumero(pedido.cliente.telefone)
    if (telefone.length < 12) return false
    const texto = mensagemClienteOrcamentoSite(pedido, { numeroFormatado: orc.numeroFormatado })

    let timer: ReturnType<typeof setTimeout> | undefined
    const limite = new Promise<{ ok: false }>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false }), TEMPO_MAXIMO_MS)
    })
    const r = await Promise.race([enviarMensagemWhatsapp(telefone, texto), limite]).finally(() => clearTimeout(timer))
    if (!r.ok) {
      console.warn("[loja] mensagem do robô ao cliente não foi enviada", orc.numeroFormatado)
      return false
    }

    const conversa = await getOuCriarConversa(telefone)
    await atualizarConversa(conversa.id, {
      clienteId: orc.clienteId,
      nomeTemp: pedido.cliente.nome,
      localTemp: pedido.cliente.cidade ?? conversa.localTemp,
      historico: [...conversa.historico, { role: "assistant", content: texto }],
    })
    await registrarMensagemBot({
      clienteId: orc.clienteId,
      clienteNome: pedido.cliente.nome,
      telefone,
      texto,
      origem: "automatica",
      autor: "bot",
    })
    return true
  } catch (err) {
    console.error("[loja] erro ao iniciar conversa do robô com cliente do site:", err)
    return false
  }
}
