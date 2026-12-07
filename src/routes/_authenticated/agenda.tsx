import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageCircle, Phone, Loader2 } from "lucide-react";
import { format, startOfDay, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  formatAppointmentVars,
  renderTemplate,
  hasConfirmButtonVar,
  stripConfirmButtonVar,
} from "@/lib/whatsapp";
import { toast } from "sonner";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { sendWhatsAppConfirmationMessage } from "@/lib/whatsapp.functions";


export const Route = createFileRoute("/_authenticated/agenda")({
  component: AgendaPage,
});

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  agendado: "secondary",
  confirmado: "default",
  cancelado: "destructive",
  realizado: "outline",
  faltou: "destructive",
};

function AgendaPage() {
  const start = startOfDay(new Date()).toISOString();
  const end = addDays(startOfDay(new Date()), 365).toISOString();
  const [sendingId, setSendingId] = useState<string | null>(null);
  const sendMessage = useServerFn(sendWhatsAppConfirmationMessage);

  const { data, isLoading } = useQuery({
    queryKey: ["agenda", start, end],
    queryFn: async () => {
      const [apptsRes, settingsRes, templateRes] = await Promise.all([
        supabase
          .from("appointments")
          .select(
            "id, scheduled_at, status, confirmation_token, patients(nome, telefone), service_types(nome), convenios(nome)",
          )
          .gte("scheduled_at", start)
          .lte("scheduled_at", end)
          .order("scheduled_at", { ascending: true }),
        supabase.rpc("get_clinic_public_settings").maybeSingle(),
        supabase
          .from("whatsapp_templates")
          .select("*")
          .eq("is_default", true)
          .limit(1)
          .maybeSingle(),
      ]);
      return { appts: apptsRes.data ?? [], settings: settingsRes.data, template: templateRes.data };
    },
    // Atualiza o status vindo das respostas do WhatsApp (1 = confirmado, 2 = cancelado)
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });

  type Appt = NonNullable<typeof data>["appts"][number];
  const appts: Appt[] = data?.appts ?? [];
  const grouped = appts.reduce<Record<string, Appt[]>>((acc, a) => {
    const key = format(new Date(a.scheduled_at), "yyyy-MM-dd");
    (acc[key] = acc[key] ?? []).push(a);
    return acc;
  }, {});

  const handleWhatsApp = async (a: Appt) => {
    const p = a.patients as { nome: string; telefone: string | null } | null;
    if (!p?.telefone) {
      toast.error("Paciente sem telefone cadastrado.");
      return;
    }
    if (!data?.template) {
      toast.error("Configure um template padrão em Templates WhatsApp.");
      return;
    }
    const vars = formatAppointmentVars({
      patientName: p.nome,
      scheduledAt: new Date(a.scheduled_at),
      serviceName: (a.service_types as { nome: string } | null)?.nome ?? null,
      convenioName: (a.convenios as { nome: string } | null)?.nome ?? null,
      clinicName: data.settings?.nome_clinica ?? "Clínica",
      confirmationToken: a.confirmation_token,
    });
    const rendered = renderTemplate(data.template.corpo, vars);
    const withButton = hasConfirmButtonVar(rendered);
    const msg = stripConfirmButtonVar(rendered);

    setSendingId(a.id);
    try {
      const result = await sendMessage({
        data: { to: p.telefone, text: msg, token: a.confirmation_token, withButton, appointmentId: a.id },
      });

      if (result && "success" in result && result.success) {
        toast.success(`Mensagem enviada com sucesso para ${p.nome}!`);
      } else {
        const errorMsg = result && "error" in result ? result.error : "Erro desconhecido";
        toast.error(`Falha ao enviar mensagem: ${errorMsg}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Erro interno ao enviar mensagem.");
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agenda</h1>
          <p className="text-sm text-muted-foreground">Atendimentos de hoje e próximos 365 dias.</p>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : !Object.keys(grouped).length ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Nenhum agendamento.
          </CardContent>
        </Card>
      ) : (
        Object.entries(grouped).map(([day, items]) => (
          <Card key={day}>
            <CardHeader>
              <CardTitle className="text-base capitalize">
                {format(new Date(day + "T00:00:00"), "EEEE, dd 'de' MMMM", { locale: ptBR })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y">
                {items.map((a) => {
                  const p = a.patients as { nome: string; telefone: string | null } | null;
                  const s = a.service_types as { nome: string } | null;
                  return (
                    <div
                      key={a.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      {/* Primeira linha: hora + nome do paciente */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="text-lg font-semibold text-primary w-16 shrink-0">
                          {format(new Date(a.scheduled_at), "HH:mm")}
                        </div>
                        <div className="font-medium truncate">{p?.nome ?? "—"}</div>
                      </div>

                      {/* Segunda linha: telefone, serviço, status, WhatsApp */}
                      <div className="flex flex-wrap items-center gap-2 pl-[4.75rem] sm:pl-0">
                        {p?.telefone && (
                          <span className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Phone className="size-3" />
                            {p.telefone}
                          </span>
                        )}
                        <span className="text-sm text-muted-foreground">{s?.nome ?? "—"}</span>
                        <Badge variant={statusVariant[a.status]} className="capitalize">
                          {a.status}
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleWhatsApp(a)}
                          disabled={!p?.telefone || sendingId !== null}
                        >
                          {sendingId === a.id ? (
                            <Loader2 className="size-4 mr-1 animate-spin" />
                          ) : (
                            <MessageCircle className="size-4 mr-1" />
                          )}
                          WhatsApp
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
