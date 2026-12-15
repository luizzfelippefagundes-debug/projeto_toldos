"use client"

import { useState } from "react"
import Link from "next/link"
import { Bell, CheckCircle2, RotateCcw, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAlertas, type CategoriaAlerta } from "@/hooks/use-alertas"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

export default function AlertasPage() {
  const {
    secoes,
    apagarAlerta,
    limparTodos,
    restaurarTodos,
    total,
    temDispensados,
  } = useAlertas()

  const [abaAtiva, setAbaAtiva] = useState<"todas" | CategoriaAlerta>("todas")

  const secoesVisiveis =
    abaAtiva === "todas"
      ? secoes
      : secoes.filter((s) => s.categoria === abaAtiva)

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
              <Bell className="h-5 w-5" />
            </span>
            Alertas e Notificações
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Comunicados do telão, prazos de produção, retornos de vendas e contas financeiras.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {temDispensados && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 cursor-pointer"
              onClick={() => {
                restaurarTodos()
                toast.success("Alertas dispensados restaurados.")
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar dispensados
            </Button>
          )}
          {total > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-rose-500 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
              onClick={() => {
                limparTodos()
                toast.success("Todos os alertas foram limpos.")
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar todos
            </Button>
          )}
        </div>
      </div>

      {secoes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAbaAtiva("todas")}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              abaAtiva === "todas"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            Todas ({total})
          </button>
          {secoes.map((sec) => (
            <button
              key={sec.categoria}
              type="button"
              onClick={() => setAbaAtiva(sec.categoria)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                abaAtiva === sec.categoria
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {sec.titulo} ({sec.alertas.length})
            </button>
          ))}
        </div>
      )}

      {secoesVisiveis.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
            <p className="font-semibold text-base">Tudo em dia por aqui!</p>
            <p className="text-sm text-muted-foreground">
              Nenhum alerta pendente no momento.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {secoesVisiveis.map((sec) => (
            <Card key={sec.categoria}>
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  {sec.titulo}
                </CardTitle>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold">
                  {sec.alertas.length}
                </span>
              </CardHeader>
              <CardContent className="space-y-2">
                {sec.alertas.map((alerta) => (
                  <div
                    key={alerta.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5"
                  >
                    <p className="text-sm font-medium text-foreground min-w-0 break-words">
                      {alerta.texto}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        nativeButton={false}
                        render={<Link href={alerta.href} />}
                        className="h-7 px-2.5 text-xs font-semibold text-primary"
                      >
                        Ver →
                      </Button>
                      <button
                        type="button"
                        onClick={() => apagarAlerta(alerta.id)}
                        className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Dispensar alerta"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
