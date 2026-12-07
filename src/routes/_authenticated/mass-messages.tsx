import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MessageCircle,
  Plus,
  Pencil,
  Trash2,
  Play,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  History,
  Settings2,
  Loader2,
  ListChecks,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  formatAppointmentVars,
  renderTemplate,
  hasConfirmButtonVar,
  stripConfirmButtonVar,
  formatLeadTime,
  getAutomaticReminderSendAt,
  formatInClinicTZ,
} from "@/lib/whatsapp";
import { triggerAutomaticReminders } from "@/lib/whatsapp.server";
import { sendWhatsAppMessage, sendWhatsAppConfirmationMessage } from "@/lib/whatsapp.functions";

export const Route = createFileRoute("/_authenticated/mass-messages")({
  head: () => ({
    meta: [
      { title: "Mensagens automáticas | ClínicaERP" },
      {
        name: "description",
        content: "Configure e acompanhe mensagens automáticas de lembrete para os atendimentos.",
      },
      { property: "og:title", content: "Mensagens automáticas | ClínicaERP" },
      {
        property: "og:description",
        content: "Configure e acompanhe mensagens automáticas de lembrete para os atendimentos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MassMessagesPage,
});

interface SendingProfile {
  id: string;
  nome: string;
  template_id: string;
  dias_antes: number;
  horario_disparo: string;
  ativo: boolean;
  service_type_id?: string | null;
  convenio_id?: string | null;
}

function MassMessagesPage() {
  const qc = useQueryClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const sendMessage = useServerFn(sendWhatsAppMessage);
  const sendConfirmMessage = useServerFn(sendWhatsAppConfirmationMessage);

  // Manual Tab State
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [serviceId, setServiceId] = useState("all");
  const [convId, setConvId] = useState("all");
  const [templateId, setTemplateId] = useState("");

  // Profiles Tab State
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<SendingProfile | null>(null);
  const [profileForm, setProfileForm] = useState({
    id: "",
    nome: "",
    template_id: "",
    antecedencia_horas: 24,
    ativo: true,
    service_type_id: "all",
    convenio_id: "all",
  });

  // Queries
  const { data: services } = useQuery({
    queryKey: ["services-list"],
    queryFn: async () => (await supabase.from("service_types").select("*")).data ?? [],
  });
  const { data: convenios } = useQuery({
    queryKey: ["convenios-list"],
    queryFn: async () => (await supabase.from("convenios").select("*")).data ?? [],
  });
  const { data: templates } = useQuery({
    queryKey: ["whatsapp_templates"],
    queryFn: async () =>
      (await supabase.from("whatsapp_templates").select("*").order("nome")).data ?? [],
  });
  const { data: settings } = useQuery({
    queryKey: ["clinic_public_settings"],
    queryFn: async () =>
      (await supabase.rpc("get_clinic_public_settings").maybeSingle()).data,
  });

  // Query appointments for Manual sending
  const { data: appts } = useQuery({
    queryKey: ["mass-appts", dateFrom, dateTo, serviceId, convId],
    queryFn: async () => {
      let q = supabase
        .from("appointments")
        .select(
          "id, scheduled_at, confirmation_token, patients(nome, telefone), service_types(nome), convenios(nome)",
        )
        .gte("scheduled_at", `${dateFrom}T00:00:00`)
        .lte("scheduled_at", `${dateTo}T23:59:59`)
        .order("scheduled_at");
      if (serviceId !== "all") q = q.eq("service_type_id", serviceId);
      if (convId !== "all") q = q.eq("convenio_id", convId);
      return (await q).data ?? [];
    },
  });

  // Query sending profiles (Automatic)
  const { data: profiles, isLoading: isLoadingProfiles } = useQuery({
    queryKey: ["whatsapp_sending_profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_sending_profiles")
        .select(
          `
          *,
          whatsapp_templates (id, nome),
          service_types (id, nome),
          convenios (id, nome)
        `,
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Query sending logs (History)
  const { data: logs, isLoading: isLoadingLogs } = useQuery({
    queryKey: ["whatsapp_sending_logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_sending_logs")
        .select(
          `
          *,
          whatsapp_sending_profiles (nome),
          appointments (
            scheduled_at,
            patients (nome, telefone)
          )
        `,
        )
        .order("sent_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Lista de envio do dia (por perfil automático ativo)
  const activeProfiles = useMemo(() => (profiles ?? []).filter((p) => p.ativo), [profiles]);

  const { data: dailyList, isLoading: isLoadingDaily } = useQuery({
    queryKey: ["daily-profile-list", today, activeProfiles.map((p) => p.id).join(",")],
    enabled: !!profiles,
    queryFn: async () => {
      const result = [];
      for (const p of activeProfiles) {
        const leadHours = p.dias_antes;
        const sendDayStart = new Date(`${today}T00:00:00-03:00`);
        const sendDayEnd = new Date(`${today}T23:59:59.999-03:00`);
        const appointmentStart = new Date(sendDayStart.getTime() + leadHours * 60 * 60 * 1000);
        const appointmentEnd = new Date(sendDayEnd.getTime() + leadHours * 60 * 60 * 1000);

        let q = supabase
          .from("appointments")
          .select(
            "id, scheduled_at, status, patients(nome, telefone, telefone_2), service_types(nome), convenios(nome)",
          )
          .gte("scheduled_at", appointmentStart.toISOString())
          .lte("scheduled_at", appointmentEnd.toISOString())
          .neq("status", "cancelado")
          .order("scheduled_at");
        if (p.service_type_id) q = q.eq("service_type_id", p.service_type_id);
        if (p.convenio_id) q = q.eq("convenio_id", p.convenio_id);

        const { data: rows } = await q;
        const appointments = rows ?? [];

        let sentIds: string[] = [];
        if (appointments.length) {
          const { data: sentLogs } = await supabase
            .from("whatsapp_sending_logs")
            .select("appointment_id")
            .eq("profile_id", p.id)
            .eq("status", "sucesso")
            .in(
              "appointment_id",
              appointments.map((a) => a.id),
            );
          sentIds = (sentLogs ?? []).map((l) => l.appointment_id);
        }

        result.push({
          profile: p,
          leadHours,
          appointments,
          sentIds,
        });
      }
      return result;
    },
  });

  const template = useMemo(
    () => templates?.find((t) => t.id === templateId) ?? templates?.find((t) => t.is_default),
    [templates, templateId],
  );

  const getMessageText = (a: NonNullable<typeof appts>[number]) => {
    if (!template) return "";
    const p = a.patients as { nome: string; telefone: string | null } | null;
    if (!p?.telefone) return "";
    const vars = formatAppointmentVars({
      patientName: p.nome,
      scheduledAt: new Date(a.scheduled_at),
      serviceName: (a.service_types as { nome: string } | null)?.nome ?? null,
      convenioName: (a.convenios as { nome: string } | null)?.nome ?? null,
      clinicName: settings?.nome_clinica ?? "Clínica",
      confirmationToken: a.confirmation_token,
      baseUrl: settings?.confirmation_base_url || "",
    });
    return stripConfirmButtonVar(renderTemplate(template.corpo, vars));
  };

  const handleSendManual = async (a: NonNullable<typeof appts>[number]) => {
    const p = a.patients as { nome: string; telefone: string | null } | null;
    if (!p?.telefone) {
      toast.error("Paciente sem telefone cadastrado.");
      return;
    }
    const text = getMessageText(a);
    if (!text) {
      toast.error("Selecione um template válido.");
      return;
    }

    setSendingId(a.id);
    try {
      const withButton = !!template && hasConfirmButtonVar(template.corpo);
      const result = withButton
        ? await sendConfirmMessage({
            data: { to: p.telefone, text, token: a.confirmation_token ?? "", withButton: true, appointmentId: a.id },
          })
        : await sendMessage({ data: { to: p.telefone, text, appointmentId: a.id } });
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

  // Mutations
  const saveProfileMut = useMutation({
    mutationFn: async (profile: typeof profileForm) => {
      const payload = {
        nome: profile.nome,
        template_id: profile.template_id,
        dias_antes: profile.antecedencia_horas,
        ativo: profile.ativo,
        service_type_id: profile.service_type_id === "all" ? null : profile.service_type_id,
        convenio_id: profile.convenio_id === "all" ? null : profile.convenio_id,
      };

      if (profile.id) {
        const { error } = await supabase
          .from("whatsapp_sending_profiles")
          .update(payload)
          .eq("id", profile.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("whatsapp_sending_profiles").insert(payload as never);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Perfil de disparo salvo com sucesso!");
      qc.invalidateQueries({ queryKey: ["whatsapp_sending_profiles"] });
      setProfileDialogOpen(false);
      setEditingProfile(null);
    },
    onError: (err: Error) => {
      toast.error(`Erro ao salvar perfil: ${err.message}`);
    },
  });

  const toggleProfileMut = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase
        .from("whatsapp_sending_profiles")
        .update({ ativo })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["whatsapp_sending_profiles"] });
      toast.success("Status do perfil atualizado!");
    },
    onError: (err: Error) => {
      toast.error(`Erro ao atualizar perfil: ${err.message}`);
    },
  });

  const deleteProfileMut = useMutation({
    mutationFn: async (id: string) => {
      if (!confirm("Tem certeza que deseja excluir este perfil?")) return;
      const { error } = await supabase.from("whatsapp_sending_profiles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Perfil excluído.");
      qc.invalidateQueries({ queryKey: ["whatsapp_sending_profiles"] });
    },
    onError: (err: Error) => {
      toast.error(`Erro ao excluir perfil: ${err.message}`);
    },
  });

  const runAutomaticReminders = useServerFn(triggerAutomaticReminders);
  const runAutomaticRemindersMut = useMutation({
    mutationFn: async () => {
      const res = await runAutomaticReminders({ data: { force: false } });
      if ("error" in res && res.error) {
        throw new Error(res.error as string);
      }
      return res as { success: boolean; message: string; sentCount: number; errorCount: number };
    },
    onSuccess: (res) => {
      toast.success(res.message || "Disparos manuais de fila finalizados.");
      qc.invalidateQueries({ queryKey: ["whatsapp_sending_logs"] });
    },
    onError: (err: Error) => {
      toast.error(`Erro ao executar disparos automáticos: ${err.message}`);
    },
  });

  // Profile Dialog Handlers
  const handleNewProfile = () => {
    setProfileForm({
      id: "",
      nome: "",
      template_id: templates?.[0]?.id || "",
      antecedencia_horas: 24,
      ativo: true,
      service_type_id: "all",
      convenio_id: "all",
    });
    setEditingProfile(null);
    setProfileDialogOpen(true);
  };

  const handleEditProfile = (p: SendingProfile) => {
    setProfileForm({
      id: p.id,
      nome: p.nome,
      template_id: p.template_id,
      antecedencia_horas: p.dias_antes,
      ativo: p.ativo,
      service_type_id: p.service_type_id || "all",
      convenio_id: p.convenio_id || "all",
    });
    setEditingProfile(p);
    setProfileDialogOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.nome) return toast.error("Por favor, digite o nome do perfil.");
    if (!profileForm.template_id) return toast.error("Selecione um template de envio.");
    saveProfileMut.mutate(profileForm);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mensagens em Massa</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie disparos manuais, automáticos e acompanhe o histórico de envios do WhatsApp.
          </p>
        </div>
        <Button
          onClick={() => runAutomaticRemindersMut.mutate()}
          disabled={runAutomaticRemindersMut.isPending}
          className="sm:self-end bg-primary hover:bg-primary/90"
        >
          {runAutomaticRemindersMut.isPending ? (
            <>
              <Clock className="size-4 mr-2 animate-spin" /> Processando...
            </>
          ) : (
            <>
              <Play className="size-4 mr-2" /> Verificar Envios Pendentes
            </>
          )}
        </Button>
      </div>

      <Tabs defaultValue="manual" className="space-y-6">
        <TabsList className="bg-muted/50 p-1 rounded-lg flex-wrap h-auto">
          <TabsTrigger value="daily" className="flex items-center gap-2">
            <ListChecks className="size-4" /> Lista do Dia
          </TabsTrigger>
          <TabsTrigger value="manual" className="flex items-center gap-2">
            <Send className="size-4" /> Envio Manual
          </TabsTrigger>
          <TabsTrigger value="profiles" className="flex items-center gap-2">
            <Settings2 className="size-4" /> Perfis Automáticos
          </TabsTrigger>
          <TabsTrigger value="logs" className="flex items-center gap-2">
            <History className="size-4" /> Histórico de Disparos
          </TabsTrigger>
        </TabsList>

        {/* Tab: Lista de envio do dia (perfis automáticos) */}
        <TabsContent value="daily" className="space-y-6">
          <div>
            <h2 className="text-lg font-medium">Lista de Envio do Dia</h2>
            <p className="text-sm text-muted-foreground">
              Pacientes que os perfis automáticos ativos irão contatar hoje, conforme a antecedência
              exata calculada pelo horário do atendimento.
            </p>
          </div>

          {isLoadingDaily ? (
            <Card>
              <CardContent className="pt-6 text-sm text-muted-foreground">
                Carregando lista do dia...
              </CardContent>
            </Card>
          ) : !dailyList?.length ? (
            <Card>
              <CardContent className="pt-6 text-sm text-muted-foreground">
                Nenhum perfil automático ativo configurado.
              </CardContent>
            </Card>
          ) : (
            dailyList.map((item) => (
              <Card key={item.profile.id}>
                <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <CardTitle className="text-base">{item.profile.nome}</CardTitle>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline">
                      {formatLeadTime(item.leadHours)} antes
                    </Badge>
                    <Badge variant="outline">
                      Horário baseado no atendimento
                    </Badge>
                    <Badge variant="secondary">
                      {item.appointments.length} paciente(s) · {item.sentIds.length} enviado(s)
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Envio previsto</TableHead>
                        <TableHead>Atendimento</TableHead>
                        <TableHead>Paciente</TableHead>
                        <TableHead>Telefone</TableHead>
                        <TableHead>Serviço</TableHead>
                        <TableHead>Convênio</TableHead>
                        <TableHead>Envio</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {!item.appointments.length ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground">
                            Nenhum paciente na lista deste perfil hoje.
                          </TableCell>
                        </TableRow>
                      ) : (
                        item.appointments.map((a) => {
                          const p = a.patients as {
                            nome: string;
                            telefone: string | null;
                            telefone_2: string | null;
                          } | null;
                          const phone = p?.telefone || p?.telefone_2 || null;
                          const sent = item.sentIds.includes(a.id);
                          return (
                            <TableRow key={a.id}>
                              <TableCell>
                                {formatInClinicTZ(
                                  getAutomaticReminderSendAt(a.scheduled_at, item.leadHours),
                                  "time",
                                )}
                              </TableCell>
                              <TableCell>
                                {formatInClinicTZ(new Date(a.scheduled_at), "date")} {formatInClinicTZ(new Date(a.scheduled_at), "time")}
                              </TableCell>
                              <TableCell className="font-medium">{p?.nome ?? "—"}</TableCell>
                              <TableCell>{phone ?? "—"}</TableCell>
                              <TableCell>
                                {(a.service_types as { nome: string } | null)?.nome ?? "—"}
                              </TableCell>
                              <TableCell>
                                {(a.convenios as { nome: string } | null)?.nome ?? "—"}
                              </TableCell>
                              <TableCell>
                                {sent ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 text-sm">
                                    <CheckCircle2 className="size-4" /> Enviado
                                  </span>
                                ) : !phone ? (
                                  <span className="inline-flex items-center gap-1 text-destructive text-sm">
                                    <AlertCircle className="size-4" /> Sem telefone
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-muted-foreground text-sm">
                                    <Clock className="size-4" /> Pendente
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Tab 1: Manual Sending */}
        <TabsContent value="manual" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filtros de Busca</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-5">
              <div>
                <Label>De</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div>
                <Label>Até</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div>
                <Label>Serviço</Label>
                <Select value={serviceId} onValueChange={setServiceId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {services?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Convênio</Label>
                <Select value={convId} onValueChange={setConvId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {convenios?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Template</Label>
                <Select value={templateId || template?.id || ""} onValueChange={setTemplateId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates?.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome}
                        {t.is_default ? " (padrão)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {appts?.length ?? 0} agendamentos no período
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data/Hora</TableHead>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Serviço</TableHead>
                    <TableHead className="w-32"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!appts?.length ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Nenhum agendamento encontrado no período.
                      </TableCell>
                    </TableRow>
                  ) : (
                    appts.map((a) => {
                      const p = a.patients as { nome: string; telefone: string | null } | null;
                      const hasPhone = !!p?.telefone;
                      const hasTemplate = !!template;
                      const canSend = hasPhone && hasTemplate;
                      return (
                        <TableRow key={a.id}>
                          <TableCell>
                            {format(new Date(a.scheduled_at), "dd/MM HH:mm", { locale: ptBR })}
                          </TableCell>
                          <TableCell className="font-medium">{p?.nome ?? "—"}</TableCell>
                          <TableCell>{p?.telefone ?? "—"}</TableCell>
                          <TableCell>
                            {(a.service_types as { nome: string } | null)?.nome ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!canSend || sendingId !== null}
                              onClick={() => handleSendManual(a)}
                            >
                              {sendingId === a.id ? (
                                <Loader2 className="size-4 mr-1 animate-spin" />
                              ) : (
                                <MessageCircle className="size-4 mr-1" />
                              )}
                              Enviar
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              {!template && (
                <p className="text-sm text-amber-500 mt-3 flex items-center gap-1">
                  <AlertCircle className="size-4" /> Selecione um template nas opções de filtro para
                  habilitar o envio.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Automatic Sending Profiles */}
        <TabsContent value="profiles" className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-lg font-medium">Perfis de Envio Automático</h2>
              <p className="text-sm text-muted-foreground">
                Configurações para envio automático do WhatsApp com base nas regras.
              </p>
            </div>
            <Button onClick={handleNewProfile} size="sm">
              <Plus className="size-4 mr-2" /> Novo Perfil
            </Button>
          </div>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead>Antecedência</TableHead>
                    <TableHead>Serviço</TableHead>
                    <TableHead>Convênio</TableHead>
                    <TableHead className="w-24">Ativo</TableHead>
                    <TableHead className="w-24"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingProfiles ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Carregando perfis...
                      </TableCell>
                    </TableRow>
                  ) : !profiles?.length ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Nenhum perfil de disparo automático configurado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    profiles.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.nome}</TableCell>
                        <TableCell>
                          {(p.whatsapp_templates as { nome: string } | null)?.nome || "—"}
                        </TableCell>
                        <TableCell>
                          {formatLeadTime(p.dias_antes)}
                        </TableCell>
                        <TableCell>
                          {(p.service_types as { nome: string } | null)?.nome || "Todos"}
                        </TableCell>
                        <TableCell>
                          {(p.convenios as { nome: string } | null)?.nome || "Todos"}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={p.ativo}
                            onCheckedChange={(val) =>
                              toggleProfileMut.mutate({ id: p.id, ativo: val })
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 justify-end">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditProfile(p)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteProfileMut.mutate(p.id)}
                              disabled={deleteProfileMut.isPending}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: History / Logs */}
        <TabsContent value="logs" className="space-y-6">
          <div>
            <h2 className="text-lg font-medium">Histórico de Disparos Automáticos</h2>
            <p className="text-sm text-muted-foreground">
              Últimas 100 tentativas de envio automático realizadas pelo sistema.
            </p>
          </div>

          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data de Envio</TableHead>
                    <TableHead>Perfil Utilizado</TableHead>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Agendamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Erro / Detalhes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingLogs ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Carregando histórico...
                      </TableCell>
                    </TableRow>
                  ) : !logs?.length ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Nenhum disparo registrado no histórico.
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((l) => {
                      const appt = l.appointments as {
                        scheduled_at: string;
                        patients: { nome: string; telefone: string | null } | null;
                      } | null;
                      const patient = appt?.patients;
                      return (
                        <TableRow key={l.id}>
                          <TableCell>
                            {format(new Date(l.sent_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                          </TableCell>
                          <TableCell className="font-medium">
                            {(l.whatsapp_sending_profiles as { nome: string } | null)?.nome || "—"}
                          </TableCell>
                          <TableCell>{patient?.nome || "—"}</TableCell>
                          <TableCell>{patient?.telefone || "—"}</TableCell>
                          <TableCell>
                            {appt?.scheduled_at
                              ? format(new Date(appt.scheduled_at), "dd/MM HH:mm")
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {l.status === "sucesso" ? (
                              <Badge className="bg-green-500 hover:bg-green-600 text-white flex items-center gap-1 w-24 justify-center">
                                <CheckCircle2 className="size-3" /> Sucesso
                              </Badge>
                            ) : (
                              <Badge
                                variant="destructive"
                                className="flex items-center gap-1 w-24 justify-center"
                              >
                                <AlertCircle className="size-3" /> Falha
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                            {l.error_message || "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Profile CRUD Dialog */}
      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>
              {editingProfile ? "Editar Perfil de Disparo" : "Novo Perfil de Disparo"}
            </DialogTitle>
            <DialogDescription>
              Configure uma regra para enviar mensagens automáticas buscando os agendamentos da
              clínica.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
            <div className="space-y-1">
              <Label>Nome da Regra / Perfil *</Label>
              <Input
                placeholder="Ex: Lembrete de consulta 1 dia antes"
                required
                value={profileForm.nome}
                onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
              />
            </div>

            <div className="space-y-1">
                <Label>Antecedência em horas *</Label>
                <Input
                  type="number"
                  min={1}
                  max={8760}
                  required
                  value={profileForm.antecedencia_horas}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, antecedencia_horas: parseInt(e.target.value) || 1 }))
                  }
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {formatLeadTime(profileForm.antecedencia_horas)} antes do horário agendado. Ex.: 24 horas = 1 dia; 240 horas = 10 dias.
                </p>
            </div>

            <div className="space-y-1">
              <Label>Template de Mensagem (WhatsApp) *</Label>
              <Select
                value={profileForm.template_id}
                onValueChange={(val) => setForm((prev) => ({ ...prev, template_id: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um template" />
                </SelectTrigger>
                <SelectContent>
                  {templates?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Filtrar por Tipo de Serviço</Label>
              <Select
                value={profileForm.service_type_id}
                onValueChange={(val) => setForm((prev) => ({ ...prev, service_type_id: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos os serviços" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os serviços</SelectItem>
                  {services?.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Filtrar por Convênio</Label>
              <Select
                value={profileForm.convenio_id}
                onValueChange={(val) => setForm((prev) => ({ ...prev, convenio_id: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos os convênios" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os convênios</SelectItem>
                  {convenios?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Label htmlFor="profile-active">Perfil Ativo</Label>
              <Switch
                id="profile-active"
                checked={profileForm.ativo}
                onCheckedChange={(val) => setForm((prev) => ({ ...prev, ativo: val }))}
              />
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setProfileDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveProfileMut.isPending}>
                Salvar Regra
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );

  // Helper helper to update profileForm cleanly
  function setForm(updater: (prev: typeof profileForm) => typeof profileForm) {
    setProfileForm(updater);
  }
}
