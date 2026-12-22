export type TipoMaterial =
  | "Lona"
  | "ACM"
  | "PVC"
  | "Adesivo Vinil"
  | "Metalon"
  | "Outro"

export type UnidadeMedida = "m2" | "unidade"

export interface Material {
  id: string
  nome: string
  tipo: TipoMaterial
  unidade: UnidadeMedida
  precoUnitario: number
  estoqueMinimo: number
  quantidadeEstoque: number
}

export type FormaCobranca = "fixo" | "hora" | "m2" | "percentual"

export interface Servico {
  id: string
  nome: string
  formaCobranca: FormaCobranca
  valor: number
  ferramentas?: string
}

export interface Cliente {
  id: string
  nome: string
  telefone: string
  email?: string
  cpf?: string
  origem?: "whatsapp" | "balcao" | "loja" | string
}

export interface Acabamento {
  id: string
  nome: string
  precoUnitario: number
  unidade: string
}

export interface EquipamentoAcesso {
  id: string
  nome: string
  precoDiaria: number
}

export type StatusOrcamento = "aberto" | "fechado" | "cancelado"

export interface AcabamentoSelecionado {
  acabamentoId: string
  quantidade: number
  // Quando informado, substitui precoUnitario × quantidade no cálculo.
  valorDireto?: number
}

export interface InstalacaoOrcamento {
  incluida: boolean
  horas: number
  custoHora: number
  numAjudantes: number
  diariaAjudante: number
  equipamentoId: string
}

export interface DeslocamentoOrcamento {
  incluido: boolean
  distanciaKm: number
  custoPorKm: number
  pedagio: number
  alimentacao: number
}

export interface FotoOrcamento {
  url: string
  legenda: string
}

// Campos de produto de um item: material, serviço, medidas, quantidade e
// acabamentos. O item principal do orçamento e cada item adicional têm isso.
export interface ItemProduto {
  materialId: string
  servicoId: string
  largura: number
  altura: number
  quantidadeUnidades: number
  horasEstimadas: number
  acabamentos?: AcabamentoSelecionado[]
  observacao?: string
  // Ajuste em R$ exclusivo deste item (+ acréscimo ou - desconto).
  ajusteManual?: number
}

// Item a mais no mesmo orçamento (ex.: uma janela junto com as portas). Não
// repete instalação, desconto etc.: esses valem pro orçamento todo e ficam no
// item principal.
export interface ItemAdicional extends ItemProduto {
  id: string
  // Preenchidos ao fechar (mesma ideia do materialFechado/quantidadeMaterialDebitada
  // do orçamento, que descrevem o item principal).
  materialFechado?: {
    id: string
    nome: string
    unidade: UnidadeMedida
    quantidade: number
    custo: number
  }
  quantidadeMaterialDebitada?: number
}

export interface OrcamentoItem extends ItemProduto {
  itensAdicionais?: ItemAdicional[]
  instalacao?: InstalacaoOrcamento
  deslocamento?: DeslocamentoOrcamento
  margemPercent?: number
  acrescimoPercent?: number
  descontoPercent?: number
  impostoPercent?: number
  // Usados só no PDF oficial; ficam dentro do item (JSONB) pra não precisar de coluna nova.
  condicoesPagamento?: string
  fotos?: FotoOrcamento[]
  // % cobrado como entrada ao fechar; o resto é cobrado na entrega. Sem o
  // campo (orçamentos antigos) ou 0/100, é um pagamento único.
  entradaPercent?: number
  // % de comissão/bônus para cada colaborador que produzir a peça na fábrica (não dividido).
  comissaoPercent?: number
}

// Acompanhamento comercial depois de emitir o orçamento (quadro Retornos).
export type EtapaRetorno = "aguardando" | "negociacao" | "aprovado" | "perdido"

export interface RetornoOrcamento {
  etapa: EtapaRetorno
  // YYYY-MM-DD: dia de entrar em contato de novo com o cliente.
  proximoContato?: string
  anotacao?: string
  responsavel?: string
  atualizadoEm: string
}

export interface Orcamento {
  id: string
  numero: number
  clienteId: string
  item: OrcamentoItem
  quantidadeMaterialDebitada?: number
  materialFechado?: {
    id: string
    nome: string
    unidade: UnidadeMedida
    quantidade: number
    custo: number
  }
  servicoFechado?: {
    nome: string
    ferramentas?: string
  }
  totalFechado?: number
  ajusteManual: number
  anexoNome: string | null
  anexoUrl?: string
  status: StatusOrcamento
  criadoEm: string
  fechadoEm: string | null
  validadeDias?: number
  retorno?: RetornoOrcamento
  statusProducao?: StatusPedidoRapido
  osEmitidaEm?: string
  arteUrl?: string
  arteAprovadaEm?: string
  observacao?: string
  origem?: "whatsapp" | "balcao" | "loja" | string
  fotoProntoUrl?: string
  comissaoPercent?: number
  pixCopiaECola?: string
  pixQrCodeBase64?: string
  mpPaymentId?: string
  pagoEm?: string
}

export interface EntradaEstoque {
  id: string
  materialId: string
  quantidade: number
  fornecedor?: string
  comNotaFiscal: boolean
  numeroNota?: string
  data: string
}

export type CategoriaProdutoRapido =
  | "Adesivo"
  | "Banner"
  | "Camiseta"
  | "Cartão de Visita"
  | "Lona / Faixa"
  | "Panfleto / Flyer"
  | "Outro"

export interface VarianteProdutoRapido {
  id: string
  nome: string
  preco: number
}

export interface ProdutoRapido {
  id: string
  nome: string
  categoria: CategoriaProdutoRapido
  prazoDias: number
  temAcabamento: boolean
  variantes: VarianteProdutoRapido[]
}

export type StatusPedidoRapido =
  | "aguardando"
  | "aprovado"
  | "arte"
  | "ag_confirmacao"
  | "impressao"
  | "acabamento"
  | "pronto"
  | "entregue"

export interface PedidoRapido {
  id: string
  numero: number
  produtoId: string
  varianteId: string
  acabamento: string | null
  clienteNome: string
  clienteTelefone: string
  observacao: string
  total: number
  status: StatusPedidoRapido
  criadoEm: string
  vendedorId?: string
  produtoNome?: string
  varianteNome?: string
  prazoEntregaEm?: string
  arteUrl?: string
  arteAprovadaEm?: string
  fotoProntoUrl?: string
  comissaoPercent?: number
}

export type Papel = "dono" | "producao" | "financeiro" | "operador"

export type OrigemMensagemBot = "automatica" | "lembrete" | "pergunta"

export interface MensagemBot {
  id: string
  clienteId?: string
  clienteNome: string
  telefone: string
  texto: string
  origem: OrigemMensagemBot
  autor: "bot" | "cliente"
  criadoEm: string
}

export type TipoLancamento = "receita" | "despesa"
export type StatusLancamento = "pendente" | "pago"
export type OrigemLancamento = "orcamento" | "pedido-rapido" | "manual"
export type FormaPagamento =
  | "boleto"
  | "pix"
  | "dinheiro"
  | "cartao"
  | "transferencia"

// Receitas de orçamento podem ser divididas em entrada + restante.
export type ParcelaLancamento = "entrada" | "restante"

export interface LancamentoFinanceiro {
  id: string
  descricao: string
  tipo: TipoLancamento
  categoria: string
  valor: number
  vencimento: string
  status: StatusLancamento
  pagoEm?: string
  origem: OrigemLancamento
  origemId: string | null
  criadoEm: string
  clienteId?: string
  formaPagamento?: FormaPagamento
  numeroBoleto?: string
  parcela?: ParcelaLancamento
  // Despesa pessoal: fica fora dos totais da empresa.
  pessoal?: boolean
  // Despesa fixa: aluguel, luz, internet etc. Aparece na aba de Fixas.
  despesaFixa?: boolean
  // Detalhes extras, instruções de juros/multa, fatura, etc.
  observacoes?: string
  // Código Pix Copia e Cola quando lido de fatura/boleto
  pixCopiaECola?: string
  // Timestamp ISO do último envio de recibo em PDF pelo WhatsApp (evita duplicidade)
  reciboEnviadoEm?: string
}

export type StatusVisitaTecnica = "agendada" | "realizada" | "cancelada"

export interface VisitaTecnica {
  id: string
  clienteId?: string
  clienteNome: string
  clienteTelefone?: string
  endereco: string
  data: string // YYYY-MM-DD
  horario: string // HH:MM
  responsavel?: string
  observacoes?: string
  status: StatusVisitaTecnica
  criadoEm: string
  atualizadoEm: string
}
