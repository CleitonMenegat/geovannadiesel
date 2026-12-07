import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Plus, Pencil, Trash2, Search, Upload, Download, RefreshCw, Calendar, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { toast } from "sonner";
import { loadXLSX } from "@/lib/xlsx-loader";
import { useServerFn } from "@tanstack/react-start";
import { syncGoogleCalendarPatients } from "@/lib/gcal.functions";
import { removeDuplicatePatients } from "@/lib/patients.functions";
import { ImportPatientsButton } from "@/components/import-patients-button";


export const Route = createFileRoute("/_authenticated/patients")({
  component: PatientsPage,
});

interface Patient {
  id: string;
  nome: string;
  data_nascimento: string | null;
  telefone: string | null;
  telefone_2: string | null;
  email: string | null;
  convenio_id: string | null;
  observacoes: string | null;
}

function PatientsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [conv, setConv] = useState<string>("all");
  const [editing, setEditing] = useState<Patient | null>(null);
  const [open, setOpen] = useState(false);
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [dedupLoading, setDedupLoading] = useState(false);
  const syncGoogleFn = useServerFn(syncGoogleCalendarPatients);
  const dedupFn = useServerFn(removeDuplicatePatients);

  const handleRemoveDuplicates = async () => {
    if (!confirm("Unificar pacientes duplicados (mesmo nome, telefone ou e-mail)? Os agendamentos serão transferidos para o registro mantido.")) return;
    setDedupLoading(true);
    try {
      const res = (await dedupFn()) as { success: boolean; merged: number };
      toast.success(
        res.merged > 0
          ? `${res.merged} paciente(s) duplicado(s) removido(s).`
          : "Nenhum paciente duplicado encontrado.",
      );
      qc.invalidateQueries({ queryKey: ["patients"] });
    } catch (err) {
      toast.error("Erro ao remover duplicados: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setDedupLoading(false);
    }
  };


  const handleSyncGoogle = async () => {
    setSyncingGoogle(true);
    try {
      const res = (await syncGoogleFn()) as {
        success: boolean;
        count: number;
        googleCreatedCount?: number;
        mergedCount?: number;
        reason?: string;
        error?: string;
      };
      if (!res.success) {
        if (res.reason === "disabled") {
          toast.error("Sincronização desativada. Ative o Google Agenda nas Configurações.");
        } else if (res.reason === "contacts_error") {
          toast.error(res.error || "Não foi possível acessar os contatos do Google.", {
            duration: 10000,
          });
        } else {
          toast.error("Erro ao sincronizar com o Google Agenda.");
        }
        return;
      }
      let msg = `${res.count} novos pacientes importados.`;
      if (res.mergedCount && res.mergedCount > 0) {
        msg += ` ${res.mergedCount} duplicado(s) unificado(s).`;
      }
      if (res.googleCreatedCount && res.googleCreatedCount > 0) {
        msg += ` ${res.googleCreatedCount} contatos exportados para o Google.`;
      }
      toast.success(msg);
      qc.invalidateQueries({ queryKey: ["patients"] });
    } catch (err) {
      toast.error("Google Agenda: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSyncingGoogle(false);
    }
  };

  const { data: convenios } = useQuery({
    queryKey: ["convenios"],
    queryFn: async () => (await supabase.from("convenios").select("*").order("nome")).data ?? [],
  });

  const [page, setPage] = useState(1);
  const pageSize = 100;

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const handleConvChange = (val: string) => {
    setConv(val);
    setPage(1);
  };

  const { data: patientsData, isLoading } = useQuery({
    queryKey: ["patients", search, conv, page],
    queryFn: async () => {
      let q = supabase.from("patients_searchable").select("*", { count: "exact" }).order("nome");
      if (search) {
        const cleanSearch = search.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        q = q.ilike("nome_unaccent", `%${cleanSearch}%`);
      }
      if (conv !== "all") q = q.eq("convenio_id", conv);

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      q = q.range(from, to);

      const { data, count, error } = await q;
      if (error) throw error;
      return {
        list: data ?? [],
        count: count ?? 0,
      };
    },
  });

  const patients = (patientsData?.list ?? []) as Patient[];
  const totalCount = patientsData?.count ?? 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  const handleSave = async (data: Partial<Patient> & Record<string, unknown>) => {
    const {
      nome,
      data_nascimento,
      telefone,
      telefone_2,
      email,
      convenio_id,
      observacoes,
    } = data;
    const patientPayload = {
      nome,
      data_nascimento,
      telefone,
      telefone_2,
      email,
      convenio_id,
      observacoes,
    };

    if (editing?.id) {
      const { error } = await supabase.from("patients").update(patientPayload).eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Paciente atualizado");
    } else {
      const { error } = await supabase.from("patients").insert(patientPayload as never);
      if (error) return toast.error(error.message);
      toast.success("Paciente cadastrado");
    }
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["patients"] });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir este paciente? Todos os agendamentos vinculados também serão removidos."))
      return;
    const { error } = await supabase.from("patients").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Paciente excluído");
    qc.invalidateQueries({ queryKey: ["patients"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pacientes</h1>
          <p className="text-sm text-muted-foreground">Cadastro e busca de pacientes.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSyncGoogle} disabled={syncingGoogle}>
            {syncingGoogle ? (
              <RefreshCw className="size-4 mr-2 animate-spin" />
            ) : (
              <Calendar className="size-4 mr-2" />
            )}
            Sincronizar Google
          </Button>
          <Button variant="outline" onClick={handleRemoveDuplicates} disabled={dedupLoading}>
            {dedupLoading ? (
              <RefreshCw className="size-4 mr-2 animate-spin" />
            ) : (
              <Users className="size-4 mr-2" />
            )}
            Remover duplicados
          </Button>

          <ImportPatientsButton
            convenios={convenios ?? []}
            onDone={() => qc.invalidateQueries({ queryKey: ["patients"] })}
          />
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
                Novo Paciente
              </Button>
            </DialogTrigger>
            {open && (
              <PatientDialog
                key={editing?.id ?? "new"}
                patient={editing}
                convenios={convenios ?? []}
                onSave={handleSave}
              />
            )}
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Buscar por nome..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>
            <Select value={conv} onValueChange={handleConvChange}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue placeholder="Convênio" />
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
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Convênio</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : !patients?.length ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    Nenhum paciente encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                patients.map((p) => {
                  const c = convenios?.find((x) => x.id === p.convenio_id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.nome}</TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <div>{p.telefone ?? "—"}</div>
                          {p.telefone_2 && (
                            <div className="text-xs text-muted-foreground">{p.telefone_2}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{p.email ?? "—"}</TableCell>
                      <TableCell>{c?.nome ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditing(p);
                              setOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)}>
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

          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between border-t pt-4 mt-4 gap-3">
              <p className="text-xs text-muted-foreground">
                Mostrando <strong className="font-semibold text-foreground">{Math.min((page - 1) * pageSize + 1, totalCount)}</strong> a{" "}
                <strong className="font-semibold text-foreground">{Math.min(page * pageSize, totalCount)}</strong> de{" "}
                <strong className="font-semibold text-foreground">{totalCount}</strong> pacientes
              </p>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="size-4 mr-1" />
                  Anterior
                </Button>
                <div className="text-xs font-medium px-2 text-foreground">
                  Página {page} de {totalPages}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page === totalPages}
                >
                  Próxima
                  <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PatientDialog({
  patient,
  convenios,
  onSave,
}: {
  patient: Patient | null;
  convenios: { id: string; nome: string }[];
  onSave: (d: Partial<Patient>) => void;
}) {
  const [form, setForm] = useState<Partial<Patient>>(
    patient ?? {
      nome: "",
      telefone: "",
      telefone_2: "",
      email: "",
      data_nascimento: null,
      convenio_id: null,
      observacoes: "",
    },
  );

  useEffect(() => {
    if (patient) {
      setForm(patient);
    } else {
      setForm({
        nome: "",
        telefone: "",
        telefone_2: "",
        email: "",
        data_nascimento: null,
        convenio_id: null,
        observacoes: "",
      });
    }
  }, [patient]);
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{patient ? "Editar paciente" : "Novo paciente"}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...form, convenio_id: form.convenio_id || null });
        }}
        className="space-y-4"
      >
        <div>
          <Label>Nome *</Label>
          <Input
            required
            value={form.nome ?? ""}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Telefone</Label>
            <Input
              value={form.telefone ?? ""}
              onChange={(e) => setForm({ ...form, telefone: e.target.value })}
              placeholder="(11) 99999-9999"
            />
          </div>
          <div>
            <Label>Telefone 2</Label>
            <Input
              value={form.telefone_2 ?? ""}
              onChange={(e) => setForm({ ...form, telefone_2: e.target.value })}
              placeholder="(11) 99999-9999"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Nascimento</Label>
            <Input
              type="date"
              value={form.data_nascimento ?? ""}
              onChange={(e) => setForm({ ...form, data_nascimento: e.target.value || null })}
            />
          </div>
          <div>
            <Label>E-mail</Label>
            <Input
              type="email"
              value={form.email ?? ""}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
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
              <SelectItem value="none">Sem convênio</SelectItem>
              {convenios.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Observações</Label>
          <Textarea
            value={form.observacoes ?? ""}
            onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
          />
        </div>
        <DialogFooter>
          <Button type="submit">Salvar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
