import type { StatusVisitaTecnica, VisitaTecnica } from "./types"

export function mapearVisitaRow(r: Record<string, unknown>): VisitaTecnica {
  return {
    id: String(r.id),
    clienteId: r.cliente_id ? String(r.cliente_id) : undefined,
    clienteNome: String(r.cliente_nome),
    clienteTelefone: r.cliente_telefone ? String(r.cliente_telefone) : undefined,
    endereco: String(r.endereco),
    data: String(r.data),
    horario: String(r.horario),
    responsavel: r.responsavel ? String(r.responsavel) : undefined,
    observacoes: r.observacoes ? String(r.observacoes) : undefined,
    status: (r.status as StatusVisitaTecnica) || "agendada",
    criadoEm: String(r.criado_em),
    atualizadoEm: String(r.atualizado_em),
  }
}

export function linkGoogleMaps(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`
}

export function formatarDataVisitaBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-")
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}
