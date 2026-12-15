import {
  LayoutDashboard,
  FilePlus2,
  History,
  Boxes,
  Scissors,
  Wrench,
  Warehouse,
  Factory,
  Wallet,
  Zap,
  BarChart3,
  Bot,
  Users,
  Users2,
  ArchiveX,
  Tv2,
  Megaphone,
  Smartphone,
  Images,
  PhoneCall,
  Radio,
  SlidersHorizontal,
  Coins,
  ShoppingBag,
  LifeBuoy,
  CalendarDays,
  Bell,
  type LucideIcon,
} from "lucide-react"
import type { Papel } from "@/lib/types"
import { operadorPodeAcessar } from "@/lib/papel"
import { PAPEIS_ORCAMENTOS_LOJA } from "@/lib/orcamentos-loja"

/** Contadores que podem aparecer como bolinha ao lado de um item do menu. */
export type ContadorNav = "orcamentosLojaAbertos"

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  /** Mostra a contagem (ver useContadoresNav) ao lado do item quando > 0. */
  contador?: ContadorNav
  // Quem vê esse item além do "dono" (que sempre vê tudo). Sem essa lista,
  // o item é visível pra qualquer papel.
  papeis?: Papel[]
  externo?: boolean
  // Visível apenas para o dono — escondido de todos os outros papéis.
  donoApenas?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

// Estrutura de navegação completa do sistema — usada pela sidebar da loja
// (components/layout/sidebar.tsx) e pelo menu do vendedor
// (components/vendedor/vendedor-shell.tsx), já que o vendedor também é dono
// e precisa acessar tudo, não só a área dele. A filtragem por `papeis` (ver
// usePapelAtivo) só se aplica à loja — o vendedor sempre vê tudo.
export const gruposNavegacao: NavGroup[] = [
  {
    title: "Principal",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Alertas", href: "/alertas", icon: Bell },
      { label: "Gráfica Rápida", href: "/grafica-rapida", icon: Zap },
      { label: "Novo Orçamento", href: "/orcamentos/novo", icon: FilePlus2 },
    ],
  },
  {
    title: "Comercial & Clientes",
    items: [
      { label: "Visitas Técnicas", href: "/visitas", icon: CalendarDays },
      { label: "Retornos", href: "/retornos", icon: PhoneCall },
      {
        label: "Orçamentos Site",
        href: "/orcamentos-loja",
        icon: ShoppingBag,
        papeis: PAPEIS_ORCAMENTOS_LOJA,
        contador: "orcamentosLojaAbertos",
      },
      {
        label: "Histórico de Orçamentos",
        href: "/orcamentos",
        icon: History,
        papeis: ["financeiro"],
      },
      { label: "Clientes", href: "/clientes", icon: Users },
      { label: "Área do Vendedor", href: "/vendedor", icon: Smartphone, donoApenas: true },
    ],
  },
  {
    title: "Produção & Telão",
    items: [
      {
        label: "Produção",
        href: "/producao",
        icon: Factory,
        papeis: ["producao"],
      },
      { label: "Central do Telão", href: "/avisos-tv", icon: SlidersHorizontal, donoApenas: true },
      { label: "Painel TV", href: "/tv", icon: Tv2, externo: true, donoApenas: true },
    ],
  },
  {
    title: "WhatsApp & Bot",
    items: [
      { label: "Central do Bot", href: "/bot", icon: Bot },
      { label: "Transmissão", href: "/transmissao", icon: Radio, donoApenas: true },
    ],
  },
  {
    title: "Equipe & Controle",
    items: [
      { label: "Equipe & RH", href: "/equipe", icon: Users2 },
      { label: "Exclusões", href: "/exclusoes", icon: ArchiveX, donoApenas: true },
    ],
  },
  {
    title: "Cadastros",
    items: [
      { label: "Materiais", href: "/materiais", icon: Boxes },
      { label: "Acabamentos", href: "/acabamentos", icon: Scissors },
      {
        label: "Mão de Obra",
        href: "/mao-de-obra",
        icon: Wrench,
        papeis: ["producao"],
      },
    ],
  },
  {
    title: "Estoque",
    items: [
      {
        label: "Estoque",
        href: "/estoque",
        icon: Warehouse,
        papeis: ["producao"],
      },
    ],
  },
  {
    title: "Financeiro",
    items: [
      {
        label: "Financeiro",
        href: "/financeiro",
        icon: Wallet,
        papeis: ["financeiro"],
      },
      {
        label: "Relatórios",
        href: "/relatorios",
        icon: BarChart3,
        papeis: ["financeiro"],
      },
    ],
  },
  {
    title: "Sistema",
    items: [
      {
        label: "Suporte & Mensalidade",
        href: "/mensalidade",
        icon: LifeBuoy,
        donoApenas: true,
      },
    ],
  },
]

// "Dono" sempre vê tudo; os demais papéis só veem os itens marcados pra
// eles. Grupos que ficam sem nenhum item visível também são removidos, pra
// não aparecer um título de seção vazio no menu.
export function filtrarGruposPorPapel(
  grupos: NavGroup[],
  papel: Papel
): NavGroup[] {
  return grupos
    .map((grupo) => ({
      ...grupo,
      items: grupo.items.filter((item) => {
        // Operador: só Produção e Painel TV, nada além disso.
        if (papel === "operador") return operadorPodeAcessar(item.href)
        if (item.donoApenas && papel !== "dono") return false
        if (papel === "dono") return true
        return !item.papeis || item.papeis.includes(papel)
      }),
    }))
    .filter((grupo) => grupo.items.length > 0)
}
