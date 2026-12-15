"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useData } from "@/context/data-context"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { OrcamentoDetalhes } from "@/components/orcamentos/orcamento-detalhes"
import { EnviarWhatsappDialog } from "@/components/orcamentos/enviar-whatsapp-dialog"
import { Printer, FileText, FileCheck, Pencil, Copy, RotateCcw, Trash2, MessageCircle, Factory } from "lucide-react"
import { toast } from "sonner"

export function OrcamentoDetalheDialog({
  orcamentoId,
  onOpenChange,
}: {
  orcamentoId: string | null
  onOpenChange: (open: boolean) => void
}) {
  const { orcamentos, clientes, reabrirOrcamento, duplicarOrcamento, removeOrcamento, moverOrcamentoProducao } = useData()
  const router = useRouter()
  const [confirmarRemocao, setConfirmarRemocao] = useState(false)
  const [whatsappAberto, setWhatsappAberto] = useState(false)

  const orcamento = orcamentos.find((o) => o.id === orcamentoId)
  const cliente = clientes.find((c) => c.id === orcamento?.clienteId)

  function handleReabrir() {
    if (!orcamento) return
    if (!reabrirOrcamento(orcamento.id)) {
      toast.error(
        "Não é possível reabrir: o orçamento já foi pago ou não foi encontrado."
      )
      return
    }
    toast.success("Orçamento reaberto; estoque e financeiro foram estornados.")
    onOpenChange(false)
  }

  function handleDuplicar() {
    if (!orcamento) return
    duplicarOrcamento(orcamento.id)
    onOpenChange(false)
    router.push("/orcamentos/novo")
  }

  function handleEnviarProducao() {
    if (!orcamento) return
    moverOrcamentoProducao(orcamento.id, "aprovado")
    toast.success(`OS #${orcamento.numero} enviada para a fila de Produção!`, {
      action: { label: "Ir para Produção", onClick: () => router.push("/producao") },
    })
    onOpenChange(false)
  }

  function handleRemover() {
    if (!orcamento) return
    removeOrcamento(orcamento.id)
    toast.success("Orçamento removido.")
    setConfirmarRemocao(false)
    onOpenChange(false)
  }

  return (
    <>
      <Dialog open={Boolean(orcamento)} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Detalhes do orçamento</DialogTitle>
          </DialogHeader>
          {orcamento && (
            <div className="flex flex-col gap-5">
              <OrcamentoDetalhes orcamento={orcamento} />

              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {orcamento.status !== "cancelado" && !orcamento.statusProducao && (
                  <Button
                    size="sm"
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                    onClick={handleEnviarProducao}
                  >
                    <Factory className="mr-2 h-4 w-4" />
                    Enviar p/ Produção
                  </Button>
                )}
                {orcamento.status !== "cancelado" && (
                  <Button
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<Link href={`/orcamentos/novo?editar=${orcamento.id}`} />}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Editar
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/orcamentos/${orcamento.id}/orcamento`} />}
                >
                  <FileText className="mr-2 h-4 w-4" />
                  Orçamento (PDF)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/orcamentos/${orcamento.id}/os`} />}
                >
                  <Printer className="mr-2 h-4 w-4" />
                  Imprimir OS
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/orcamentos/${orcamento.id}/contrato`} />}
                >
                  <FileCheck className="mr-2 h-4 w-4" />
                  Contrato
                </Button>
                <Button variant="outline" size="sm" onClick={handleDuplicar}>
                  <Copy className="mr-2 h-4 w-4" />
                  Duplicar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-green-700 border-green-300 hover:bg-green-50"
                  onClick={() => setWhatsappAberto(true)}
                >
                  <MessageCircle className="mr-2 h-4 w-4" />
                  WhatsApp
                </Button>
                {orcamento.status !== "aberto" && (
                  <Button variant="outline" size="sm" onClick={handleReabrir}>
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Reabrir
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmarRemocao(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remover
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {orcamento && (
        <EnviarWhatsappDialog
          open={whatsappAberto}
          onOpenChange={setWhatsappAberto}
          orcamento={orcamento}
          cliente={cliente}
        />
      )}

      <AlertDialog open={confirmarRemocao} onOpenChange={setConfirmarRemocao}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover orçamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {orcamento?.status === "fechado"
                ? "O orçamento será removido e o estoque/financeiro serão estornados. Esta ação não pode ser desfeita."
                : "O orçamento será removido permanentemente. Esta ação não pode ser desfeita."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemover}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
