import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { syncAppointmentToCalendar, deleteCalendarEvent } from "@/lib/gcal.functions";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { Plus, Pencil, Trash2, Check, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  clinicLocalDateTimeToIso,
  formatClinicDateTimeInput,
  formatInClinicTZ,
} from "@/lib/whatsapp";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";

export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({
    meta: [
      { title: "Agendamentos | Revitalize Clínica" },
      {
        name: "description",
        content: "Gerencie e filtre os agendamentos da Revitalize Clínica.",
      },
      { property: "og:title", content: "Agendamentos | Revitalize Clínica" },
      {
        property: "og:description",
        content: "Gerencie e filtre os agendamentos da Revitalize Clínica.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppointmentsPage,
});

const STATUSES = ["agendado", "confirmado", "cancelado", "realizado", "faltou"] as const;
type Status = (typeof STATUSES)[number];

const statusVariant: Record<Status, "default" | "secondary" | "destructive" | "outline"> = {
  agendado: "secondary",
  confirmado: "default",
  cancelado: "destructive",
  realizado: "outline",
  faltou: "destructive",
};

interface Appointment {
  id?: string;
  patient_id: string;
  patient_nome?: string;
  service_type_id: string | null;
  convenio_id: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: Status;
  notes: string | null;
}

function AppointmentsPage() {
  const qc = useQueryClient();
  const syncFn = useServerFn(syncAppointmentToCalendar);
  const deleteEventFn = useServerFn(deleteCalendarEvent);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterPatient, setFilterPatient] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterConvenio, setFilterConvenio] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);

  const trySync = async (appointmentId: string) => {
    try {
      const res = await syncFn({ data: { appointmentId } });
      if (res.synced) toast.success("Sincronizado com Google Agenda");
    } catch (err) {
      toast.error("Google Agenda: " + (err instanceof Error ? err.message : String(err)));
    }
  };


  const { data: services } = useQuery({
    queryKey: ["services-list"],
    queryFn: async () =>
      (await supabase.from("service_types").select("*").eq("ativo", true).order("nome")).data ?? [],
  });
  const { data: convenios } = useQuery({
    queryKey: ["convenios-list"],
    queryFn: async () => (await supabase.from("convenios").select("*").order("nome")).data ?? [],
  });

  const { data: appts, isLoading, isError } = useQuery({
    queryKey: [
      "appointments",
      filterStatus,
      filterPatient,
      filterStartDate,
      filterEndDate,
      filterConvenio,
    ],
    queryFn: async () => {
      let q = supabase
        .from("appointments")
        .select(
          "id, scheduled_at, duration_minutes, status, notes, patient_id, service_type_id, convenio_id, patients(nome, telefone), service_types(nome), convenios(nome)",
        )
        .order("scheduled_at", { ascending: true });
      if (filterStatus !== "all") q = q.eq("status", filterStatus as Status);
      if (filterConvenio !== "all") q = q.eq("convenio_id", filterConvenio);
      const start = filterStartDate
        ? clinicLocalDateTimeToIso(`${filterStartDate}T00:00`)
        : clinicLocalDateTimeToIso(`${formatClinicDateTimeInput(new Date()).slice(0, 10)}T00:00`);
      q = q.gte("scheduled_at", start);
      if (filterEndDate) {
        const end = clinicLocalDateTimeToIso(`${filterEndDate}T23:59`);
        q = q.lte("scheduled_at", end);
      }
      const { data, error } = await q;
      if (error) throw error;
      const list = data ?? [];
      return filterPatient
        ? list.filter((a) =>
            ((a.patients as { nome?: string } | null)?.nome ?? "")
              .toLowerCase()
              .includes(filterPatient.toLowerCase()),
          )
        : list;
    },
  });

  const handleSave = async (data: Appointment) => {
    // Validação de sobreposição de horários no cliente
    if (data.status !== "cancelado") {
      const targetStart = new Date(data.scheduled_at).getTime();
      if (!isNaN(targetStart)) {
        const targetEnd = targetStart + data.duration_minutes * 60000;

        // Verifica conflitos em uma janela de 12 horas antes até o término planejado
        const checkStart = new Date(targetStart - 12 * 60 * 60 * 1000).toISOString();
        const checkEnd = new Date(targetEnd).toISOString();

        let overlapQuery = supabase
          .from("appointments")
          .select("id, scheduled_at, duration_minutes, status")
          .neq("status", "cancelado")
          .gt("scheduled_at", checkStart)
          .lt("scheduled_at", checkEnd);

        if (editing?.id) {
          overlapQuery = overlapQuery.neq("id", editing.id);
        }

        const { data: overlaps, error: queryError } = await overlapQuery;

        if (queryError) {
          console.error("Erro ao verificar conflito de horário:", queryError);
        } else if (overlaps && overlaps.length > 0) {
          const hasOverlap = overlaps.some((appt) => {
            const apptStart = new Date(appt.scheduled_at).getTime();
            const apptEnd = apptStart + appt.duration_minutes * 60000;
            return apptStart < targetEnd && apptEnd > targetStart;
          });

          if (hasOverlap) {
            return toast.error(
              "Conflito de horário: Já existe um agendamento ativo que se sobrepõe a este período.",
            );
          }
        }
      }
    }

    const payload = {
      patient_id: data.patient_id,
      service_type_id: data.service_type_id,
      convenio_id: data.convenio_id,
      scheduled_at: data.scheduled_at,
      duration_minutes: data.duration_minutes,
      status: data.status,
      notes: data.notes,
    };
    let savedId: string | undefined = editing?.id;
    if (editing?.id) {
      const { error } = await supabase.from("appointments").update(payload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Agendamento atualizado");
    } else {
      const { data: inserted, error } = await supabase
        .from("appointments")
        .insert(payload as never)
        .select("id")
        .single();
      if (error) return toast.error(error.message);
      savedId = (inserted as { id: string } | null)?.id;
      toast.success("Agendamento criado");
    }
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["appointments"] });
    if (savedId) void trySync(savedId);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir agendamento?")) return;
    try {
      await deleteEventFn({ data: { appointmentId: id } });
    } catch (err) {
      console.warn("Falha ao remover evento do Google", err);
    }
    const { error } = await supabase.from("appointments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Excluído");
    qc.invalidateQueries({ queryKey: ["appointments"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agendamentos</h1>
          <p className="text-sm text-muted-foreground">Crie, edite e acompanhe agendamentos.</p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog
            open={open}
            onOpenChange={(o) => {
              setOpen(o);
              if (!o) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}>
                <Plus className="size-4 mr-2" />
                Novo
              </Button>
            </DialogTrigger>
            {open && (
              <AppointmentDialog
                key={editing?.id ?? "new"}
                appt={editing}
                services={services ?? []}
                convenios={convenios ?? []}
                onSave={handleSave}
              />
            )}
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1.4fr)_repeat(2,minmax(135px,1fr))_minmax(140px,1fr)_minmax(150px,1fr)]">
            <div>
              <Input
                id="filter-patient"
                aria-label="Paciente"
                placeholder="Buscar paciente..."
                value={filterPatient}
                onChange={(e) => setFilterPatient(e.target.value)}
              />
            </div>
            <div>
              <Input
                id="filter-start-date"
                aria-label="Data inicial"
                type="date"
                value={filterStartDate}
                max={filterEndDate || undefined}
                onChange={(e) => setFilterStartDate(e.target.value)}
              />
            </div>
            <div>
              <Input
                id="filter-end-date"
                aria-label="Data final"
                type="date"
                value={filterEndDate}
                min={filterStartDate || undefined}
                onChange={(e) => setFilterEndDate(e.target.value)}
              />
            </div>
            <div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-full" aria-label="Status">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Select value={filterConvenio} onValueChange={setFilterConvenio}>
                <SelectTrigger className="w-full" aria-label="Convênio">
                  <SelectValue placeholder="Convênio" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os convênios</SelectItem>
                  {(convenios ?? []).map((convenio) => (
                    <SelectItem key={convenio.id} value={convenio.id}>
                      {convenio.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex items-center justify-between border-b pb-3">
            <span className="text-sm text-muted-foreground">Total no período filtrado</span>
            <span className="text-lg font-semibold tabular-nums" aria-live="polite">
              {isLoading || isError ? "—" : (appts?.length ?? 0)}
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Paciente</TableHead>
                <TableHead>Serviço</TableHead>
                <TableHead>Convênio</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : isError ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-destructive">
                    Não foi possível carregar os agendamentos.
                  </TableCell>
                </TableRow>
              ) : !appts?.length ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Sem agendamentos.
                  </TableCell>
                </TableRow>
              ) : (
                appts.map((a) => {
                  const p = a.patients as { nome: string; telefone: string | null } | null;
                  const s = a.service_types as { nome: string } | null;
                  const c = a.convenios as { nome: string } | null;
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        {format(new Date(a.scheduled_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="font-medium">{p?.nome ?? "—"}</TableCell>
                      <TableCell>{s?.nome ?? "—"}</TableCell>
                      <TableCell>{c?.nome ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[a.status as Status]} className="capitalize">
                          {a.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              const local = formatClinicDateTimeInput(a.scheduled_at);
                              setEditing({
                                id: a.id,
                                patient_id: a.patient_id,
                                patient_nome: p?.nome,
                                service_type_id: a.service_type_id,
                                convenio_id: a.convenio_id,
                                scheduled_at: local,
                                duration_minutes: a.duration_minutes,
                                status: a.status as Status,
                                notes: a.notes,
                              });
                              setOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDelete(a.id)}>
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function AppointmentDialog({
  appt,
  services,
  convenios,
  onSave,
}: {
  appt: Appointment | null;
  services: { id: string; nome: string; duracao_minutos: number }[];
  convenios: { id: string; nome: string }[];
  onSave: (d: Appointment) => void;
}) {
  const emptyAppointment = (): Appointment => ({
    patient_id: "",
    service_type_id: null,
    convenio_id: null,
    scheduled_at: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
    duration_minutes: 20,
    status: "agendado" as Status,
    notes: "",
  });
  const [form, setForm] = useState<Appointment>(() => appt ?? emptyAppointment());
  const [patientSearch, setPatientSearch] = useState("");
  const [openPopover, setOpenPopover] = useState(false);

  const { data: searchResults = [] } = useQuery({
    queryKey: ["patients-search", patientSearch],
    queryFn: async () => {
      let q = supabase
        .from("patients_searchable")
        .select("id, nome, convenio_id")
        .order("nome")
        .limit(50);
      if (patientSearch) {
        const cleanSearch = patientSearch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        q = supabase
          .from("patients_searchable")
          .select("id, nome, convenio_id")
          .ilike("nome_unaccent", `%${cleanSearch}%`)
          .order("nome")
          .limit(50);
      }
      const { data } = await q;
      return data ?? [];
    },
  });

  const [currentPatientName, setCurrentPatientName] = useState<string>("");

  useEffect(() => {
    if (form.patient_id) {
      supabase
        .from("patients")
        .select("nome")
        .eq("id", form.patient_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.nome) setCurrentPatientName(data.nome);
        });
    }
  }, [form.patient_id]);

  const baseList = searchResults;
  const currentName = currentPatientName || appt?.patient_nome;
  const filtered =
    form.patient_id && !baseList.some((p) => p.id === form.patient_id)
      ? [
          { id: form.patient_id, nome: currentName ?? "Paciente atual", convenio_id: null },
          ...baseList,
        ]
      : baseList;

  const onServiceChange = (id: string) => {
    const s = services.find((x) => x.id === id);
    setForm({
      ...form,
      service_type_id: id,
      duration_minutes: s?.duracao_minutos ?? form.duration_minutes,
    });
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{appt ? "Editar agendamento" : "Novo agendamento"}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const patientId = form.patient_id || appt?.patient_id || "";
          if (!patientId) return toast.error("Selecione um paciente");
          onSave({
            ...form,
            patient_id: patientId,
            scheduled_at: clinicLocalDateTimeToIso(form.scheduled_at),
          });
        }}
        className="space-y-3 max-h-[70vh] overflow-y-auto pr-1"
      >
        <div className="flex flex-col gap-1.5 relative">
          <Label>Paciente *</Label>
          <div className="relative">
            <Input
              placeholder="Digite para buscar um paciente..."
              value={
                openPopover
                  ? patientSearch
                  : currentPatientName || appt?.patient_nome || patientSearch
              }
              onFocus={() => {
                setPatientSearch("");
                setOpenPopover(true);
              }}
              onChange={(e) => {
                setPatientSearch(e.target.value);
                setOpenPopover(true);
                if (form.patient_id) {
                  setForm({ ...form, patient_id: "" });
                  setCurrentPatientName("");
                }
              }}
              onBlur={() => setTimeout(() => setOpenPopover(false), 150)}
            />
            <ChevronsUpDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 opacity-50 pointer-events-none" />
            {openPopover && (
              <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md max-h-64 overflow-y-auto">
                {filtered.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-muted-foreground">
                    Nenhum paciente encontrado.
                  </div>
                ) : (
                  filtered.map((p) => (
                    <button
                      type="button"
                      key={p.id ?? ""}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setForm({
                          ...form,
                          patient_id: p.id ?? "",
                          convenio_id: p.convenio_id ?? form.convenio_id,
                        });
                        if (p.nome) setCurrentPatientName(p.nome);
                        setPatientSearch("");
                        setOpenPopover(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "h-4 w-4",
                          form.patient_id === p.id ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {p.nome}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Serviço</Label>
            <Select value={form.service_type_id ?? ""} onValueChange={onServiceChange}>
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                {services.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.nome} ({s.duracao_minutos}min)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Convênio</Label>
            <Select
              value={form.convenio_id ?? "none"}
              onValueChange={(v) => setForm({ ...form, convenio_id: v === "none" ? null : v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {convenios.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <Label>Data *</Label>
            <Input
              type="date"
              required
              value={format(new Date(form.scheduled_at), "yyyy-MM-dd")}
              onChange={(e) => {
                const date = e.target.value;
                const time = (() => {
                  try {
                    return format(new Date(form.scheduled_at), "HH:mm");
                  } catch (e) {
                    return "08:00";
                  }
                })();
                setForm({ ...form, scheduled_at: `${date}T${time}` });
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-3">
            <div>
              <Label>Hora *</Label>
              <Input
                type="time"
                required
                value={format(new Date(form.scheduled_at), "HH:mm")}
                onChange={(e) => {
                  const v = e.target.value;
                  const m = v.match(/^(\d{2}):(\d{2})$/);
                  if (!m) return;
                  const hh = m[1];
                  const mm = m[2];
                  const date = (() => {
                    try {
                      return format(new Date(form.scheduled_at), "yyyy-MM-dd");
                    } catch (e) {
                      return format(new Date(), "yyyy-MM-dd");
                    }
                  })();
                  setForm({ ...form, scheduled_at: `${date}T${hh}:${mm}` });
                }}
              />
            </div>
            <div>
              <Label>Duração (min)</Label>
              <Input
                type="number"
                step={20}
                min={20}
                value={form.duration_minutes}
                onChange={(e) =>
                  setForm({ ...form, duration_minutes: parseInt(e.target.value) || 20 })
                }
              />
            </div>
          </div>
          <div className="text-xs text-muted-foreground">
            Formato: {format(new Date(form.scheduled_at), "dd/MM/yyyy HH:mm")} (dd/mm/yyyy, 24h)
          </div>
        </div>
        <div>
          <Label>Status</Label>
          <Select
            value={form.status}
            onValueChange={(v) => setForm({ ...form, status: v as Status })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Observações</Label>
          <Textarea
            value={form.notes ?? ""}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
        <DialogFooter>
          <Button type="submit">Salvar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
