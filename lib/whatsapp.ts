// Telefone do cadastro ("(27) 99750-1517", "27997501517", "+55 27 ...") no
// formato que o WhatsApp pede: só dígitos, com o 55 do Brasil na frente.
// Devolve null se não parecer um telefone (menos de 10 dígitos).
export function telefoneParaWhatsapp(telefone: string): string | null {
  const digitos = telefone.replace(/\D/g, "")
  if (digitos.length < 10) return null
  // 10 ou 11 dígitos = DDD + número, sem país.
  if (digitos.length <= 11) return `55${digitos}`
  return digitos
}

// Máscara progressiva para input de telefone brasileiro: aceita colar com +55
// (12-13 dígitos começando com 55) e limita a 11 dígitos (DDD + celular) para
// evitar digitar um dígito a mais sem perceber.
export function formatarInputTelefone(valor: string): string {
  let digitos = valor.replace(/\D/g, "")
  if (digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2)
  }
  digitos = digitos.slice(0, 11)

  if (digitos.length === 0) return ""
  if (digitos.length <= 2) return `(${digitos}`
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
}

// Valida telefone brasileiro (DDD + número: 10 dígitos fixo ou 11 celular).
// Devolve mensagem de erro amigável ou null quando válido.
export function validarTelefoneBrasil(valor: string, obrigatorio = false): string | null {
  const limpo = valor.trim()
  if (!limpo) {
    return obrigatorio ? "Informe o telefone com DDD." : null
  }
  let digitos = limpo.replace(/\D/g, "")
  if (digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2)
  }
  if (digitos.length < 10 || digitos.length > 11) {
    return "Telefone inválido. Use DDD + número (10 ou 11 dígitos, ex: (27) 99999-9999)."
  }
  return null
}

export function linkWhatsapp(telefone: string, texto: string): string | null {
  const numero = telefoneParaWhatsapp(telefone)
  if (!numero) return null
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}

// Mensagem provisória de envio do orçamento. O texto definitivo ainda vai ser
// pensado com a loja: é só mudar aqui.
export function mensagemOrcamentoWhatsapp({
  clienteNome,
  numero,
  total,
  validoAte,
}: {
  clienteNome: string
  numero: string
  total: string
  validoAte: string
}): string {
  return (
    `Olá, ${clienteNome}! Tudo bem?\n\n` +
    `Segue o orçamento nº ${numero} da Toldos Print, no valor de ${total}, ` +
    `válido até ${validoAte}.\n\n` +
    `Qualquer dúvida é só chamar por aqui!`
  )
}
