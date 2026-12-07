import { useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { loadXLSX } from "@/lib/xlsx-loader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Download, Upload, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

interface ParsedAgendaRow {
  nome_paciente: string;
  telefone_paciente?: string | null;
  email_paciente?: string | null;
  nascimento_paciente?: string | null;
  data_hora: string;
  servico?: string | null;
  convenio?: string | null;
  duracao?: number | null;
  status?: string | null;
  observacoes?: string | null;
}

interface ImportAgendaButtonProps {
  className?: string;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
}

export function ImportAgendaButton({
  className,
  variant = "outline",
  size = "sm",
}: ImportAgendaButtonProps) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ParsedAgendaRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isAdmin) return null;

  const normalizeKey = (k: string) => {
    return k
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/\s+/g, "_");
  };

  const AGENDA_COLUMN_MAP: Record<string, keyof ParsedAgendaRow> = {
    nome_paciente: "nome_paciente",
    paciente: "nome_paciente",
    nome: "nome_paciente",
    telefone_paciente: "telefone_paciente",
    telefone: "telefone_paciente",
    celular: "telefone_paciente",
    phone: "telefone_paciente",
    whatsapp: "telefone_paciente",
    email_paciente: "email_paciente",
    email: "email_paciente",
    nascimento_paciente: "nascimento_paciente",
    data_nascimento: "nascimento_paciente",
    nascimento: "nascimento_paciente",
    dt_nascimento: "nascimento_paciente",
    data_hora: "data_hora",
    data: "data_hora",
    data_agendamento: "data_hora",
    data_hora_agendamento: "data_hora",
    datetime: "data_hora",
    servico: "servico",
    procedimento: "servico",
    tipo_servico: "servico",
    convenio: "convenio",
    plano: "convenio",
    duracao: "duracao",
    duracao_minutos: "duracao",
    tempo: "duracao",
    status: "status",
    observacoes: "observacoes",
    obs: "observacoes",
    notas: "observacoes",
  };

  const parseDateTime = (v: unknown): string | null => {
    if (!v) return null;
    if (v instanceof Date) {
      if (!isNaN(v.getTime())) {
        return v.toISOString();
      }
    }
    const s = String(v).trim();
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
    const m1 = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (m1) {
      const [, d, mo, y, h, min, sec] = m1;
      const dateStr = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${min.padStart(2, "0")}:${(sec || "00").padStart(2, "0")}`;
      const dObj = new Date(dateStr);
      if (!isNaN(dObj.getTime())) {
        return dObj.toISOString();
      }
    }
    const m2 = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (m2) {
      const [, y, mo, d, h, min, sec] = m2;
      const dateStr = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${min.padStart(2, "0")}:${(sec || "00").padStart(2, "0")}`;
      const dObj = new Date(dateStr);
      if (!isNaN(dObj.getTime())) {
        return dObj.toISOString();
      }
    }
    return null;
  };

  const downloadTemplate = async () => {
    try {
      const XLSX = await loadXLSX();
      const ws = XLSX.utils.aoa_to_sheet([
        [
          "nome_paciente",
          "telefone_paciente",
          "email_paciente",
          "nascimento_paciente",
          "data_hora",
          "servico",
          "convenio",
          "duracao",
          "status",
          "observacoes",
        ],
        [
          "Maria Silva",
          "(11) 99999-9999",
          "maria@email.com",
          "1990-05-12",
          "2026-06-15 14:00",
          "Consulta Médica",
          "Unimed",
          "30",
          "agendado",
          "Primeira consulta de rotina",
        ],
      ]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Agenda");
      XLSX.writeFile(wb, "modelo_agenda.xlsx");
    } catch (err) {
      toast.error("Erro ao gerar o modelo de planilha.");
      console.error(err);
    }
  };

  const handleFile = async (file: File) => {
    try {
      const XLSX = await loadXLSX();
      const parseDate = (v: unknown): string | null => {
        if (!v) return null;
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        if (typeof v === "number") {
          const d = XLSX.SSF.parse_date_code(v);
          if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
        }
        const s = String(v).trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
        const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
        if (m) {
          const [, d, mo, y] = m;
          const year = y.length === 2 ? `20${y}` : y;
          return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
        }
        return null;
      };

      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(sheet, { defval: "" }) as unknown[] as Record<
        string,
        unknown
      >[];
      const parsed: ParsedAgendaRow[] = raw
        .map((r) => {
          const out: ParsedAgendaRow = { nome_paciente: "", data_hora: "" };
          for (const [k, v] of Object.entries(r)) {
            const key = AGENDA_COLUMN_MAP[normalizeKey(k)];
            if (!key) continue;
            if (key === "data_hora") {
              const parsedDt = parseDateTime(v);
              if (parsedDt) out.data_hora = parsedDt;
            } else if (key === "nascimento_paciente") {
              out.nascimento_paciente = parseDate(v);
            } else if (key === "duracao") {
              const val = Number(v);
              out.duracao = !isNaN(val) ? val : null;
            } else {
              (out as unknown as Record<string, unknown>)[key] = v === "" ? null : String(v).trim();
            }
          }
          return out;
        })
        .filter((r) => r.nome_paciente && r.nome_paciente.trim().length > 0 && r.data_hora);
      if (!parsed.length) {
        toast.error(
          "Nenhuma linha válida. Certifique-se de preencher as colunas 'nome_paciente' e 'data_hora'.",
        );
        return;
      }
      setRows(parsed);
      setFileName(file.name);
    } catch (err) {
      toast.error("Não foi possível ler o arquivo. Use .xlsx, .xls ou .csv");
      console.error(err);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setProgressText("Buscando dados cadastrados...");
    try {
      const [patientsRes, servicesRes, conveniosRes] = await Promise.all([
        supabase.from("patients").select("id, nome, telefone"),
        supabase.from("service_types").select("id, nome, duracao_minutos"),
        supabase.from("convenios").select("id, nome"),
      ]);

      if (patientsRes.error)
        throw new Error("Erro ao buscar pacientes: " + patientsRes.error.message);
      if (servicesRes.error)
        throw new Error("Erro ao buscar serviços: " + servicesRes.error.message);
      if (conveniosRes.error)
        throw new Error("Erro ao buscar convênios: " + conveniosRes.error.message);

      const dbPatients = patientsRes.data || [];
      const dbServices = servicesRes.data || [];
      const dbConvenios = conveniosRes.data || [];

      const patientMap = new Map<string, (typeof dbPatients)[number]>();
      dbPatients.forEach((p) => {
        const phoneClean = p.telefone ? p.telefone.replace(/\D/g, "") : "";
        patientMap.set(`${p.nome.toLowerCase().trim()}_${phoneClean}`, p);
        if (!patientMap.has(p.nome.toLowerCase().trim())) {
          patientMap.set(p.nome.toLowerCase().trim(), p);
        }
      });

      const serviceMap = new Map(dbServices.map((s) => [s.nome.toLowerCase().trim(), s]));
      const convenioMap = new Map(dbConvenios.map((c) => [c.nome.toLowerCase().trim(), c]));

      const newPatientsToCreate: Map<
        string,
        {
          nome: string;
          telefone: string | null;
          email: string | null;
          data_nascimento: string | null;
        }
      > = new Map();
      const newServicesToCreate: Set<string> = new Set();
      const newConveniosToCreate: Set<string> = new Set();

      rows.forEach((r) => {
        const name = r.nome_paciente.trim();
        const phone = r.telefone_paciente ? r.telefone_paciente.trim() : null;
        const phoneClean = phone ? phone.replace(/\D/g, "") : "";
        const key = `${name.toLowerCase()}_${phoneClean}`;
        const nameOnlyKey = name.toLowerCase();

        const exists = patientMap.has(key) || patientMap.has(nameOnlyKey);
        if (!exists && !newPatientsToCreate.has(key)) {
          newPatientsToCreate.set(key, {
            nome: name,
            telefone: phone,
            email: r.email_paciente ? r.email_paciente.trim() : null,
            data_nascimento: r.nascimento_paciente || null,
          });
        }

        if (r.servico && r.servico.trim()) {
          const servName = r.servico.trim();
          if (!serviceMap.has(servName.toLowerCase())) {
            newServicesToCreate.add(servName);
          }
        }

        if (r.convenio && r.convenio.trim()) {
          const convName = r.convenio.trim();
          if (!convenioMap.has(convName.toLowerCase())) {
            newConveniosToCreate.add(convName);
          }
        }
      });

      if (newConveniosToCreate.size > 0) {
        setProgressText(`Cadastrando ${newConveniosToCreate.size} novos convênios...`);
        const convPayload = Array.from(newConveniosToCreate).map((nome) => ({ nome, ativo: true }));
        const { data, error } = await supabase
          .from("convenios")
          .insert(convPayload as never)
          .select("id, nome");
        if (error) throw new Error("Erro ao criar convênios: " + error.message);
        if (data) {
          data.forEach((c) => convenioMap.set(c.nome.toLowerCase().trim(), c));
        }
      }

      if (newServicesToCreate.size > 0) {
        setProgressText(`Cadastrando ${newServicesToCreate.size} novos serviços...`);
        const servPayload = Array.from(newServicesToCreate).map((nome) => ({
          nome,
          duracao_minutos: 30,
          ativo: true,
        }));
        const { data, error } = await supabase
          .from("service_types")
          .insert(servPayload as never)
          .select("id, nome, duracao_minutos");
        if (error) throw new Error("Erro ao criar serviços: " + error.message);
        if (data) {
          data.forEach((s) => serviceMap.set(s.nome.toLowerCase().trim(), s));
        }
      }

      if (newPatientsToCreate.size > 0) {
        setProgressText(`Cadastrando ${newPatientsToCreate.size} novos pacientes...`);
        const patientsPayload = Array.from(newPatientsToCreate.values());
        for (let i = 0; i < patientsPayload.length; i += 200) {
          const chunk = patientsPayload.slice(i, i + 200);
          const { data, error } = await supabase
            .from("patients")
            .insert(chunk as never)
            .select("id, nome, telefone");
          if (error) throw new Error("Erro ao criar pacientes: " + error.message);
          if (data) {
            data.forEach((p) => {
              const phoneClean = p.telefone ? p.telefone.replace(/\D/g, "") : "";
              patientMap.set(`${p.nome.toLowerCase().trim()}_${phoneClean}`, p);
              patientMap.set(p.nome.toLowerCase().trim(), p);
            });
          }
        }
      }

      setProgressText(`Agendando ${rows.length} compromissos...`);
      const appointmentsPayload = rows
        .map((r) => {
          const name = r.nome_paciente.trim();
          const phone = r.telefone_paciente ? r.telefone_paciente.trim() : null;
          const phoneClean = phone ? phone.replace(/\D/g, "") : "";
          const key = `${name.toLowerCase()}_${phoneClean}`;
          const nameOnlyKey = name.toLowerCase();

          const patient = patientMap.get(key) || patientMap.get(nameOnlyKey);
          if (!patient) return null;

          const serv = r.servico ? serviceMap.get(r.servico.trim().toLowerCase()) : null;
          const conv = r.convenio ? convenioMap.get(r.convenio.trim().toLowerCase()) : null;

          let status: "agendado" | "confirmado" | "cancelado" | "realizado" | "faltou" = "agendado";
          if (r.status) {
            const s = r.status.toLowerCase().trim();
            if (["agendado", "confirmado", "cancelado", "realizado", "faltou"].includes(s)) {
              status = s as "agendado" | "confirmado" | "cancelado" | "realizado" | "faltou";
            }
          }

          const durVal = r.duracao ? Number(r.duracao) : null;
          const duration = durVal && !isNaN(durVal) ? durVal : (serv?.duracao_minutos ?? 30);

          return {
            patient_id: patient.id,
            scheduled_at: r.data_hora,
            duration_minutes: duration,
            status,
            notes: r.observacoes || null,
            service_type_id: serv?.id || null,
            convenio_id: conv?.id || null,
          };
        })
        .filter(Boolean);

      let ok = 0;
      let fail = 0;
      for (let i = 0; i < appointmentsPayload.length; i += 200) {
        const chunk = appointmentsPayload.slice(i, i + 200);
        const { error } = await supabase.from("appointments").insert(chunk as never);
        if (error) {
          console.error(error);
          fail += chunk.length;
        } else {
          ok += chunk.length;
        }
      }

      setImporting(false);
      if (fail > 0) {
        toast.error(`${ok} agendamentos importados, ${fail} falharam.`);
      } else {
        toast.success(`${ok} agendamentos importados com sucesso!`);
      }

      qc.invalidateQueries({ queryKey: ["agenda"] });
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["patients"] });
      qc.invalidateQueries({ queryKey: ["patients-list"] });

      setOpen(false);
      setRows([]);
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setImporting(false);
      toast.error(err instanceof Error ? err.message : "Erro desconhecido durante importação");
    }
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        onClick={() => setOpen(true)}
      >
        <Upload className="size-4 mr-2" />
        Importar agenda
      </Button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setRows([]);
            setFileName("");
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Importar agenda via planilha</DialogTitle>
            <DialogDescription className="space-y-2">
              <p>
                Formatos aceitos: .xlsx, .xls, .csv. Colunas reconhecidas:{" "}
                <code>nome_paciente</code> (obrigatório), <code>data_hora</code> (obrigatório),{" "}
                <code>telefone_paciente</code>, <code>email_paciente</code>,{" "}
                <code>nascimento_paciente</code>, <code>servico</code>, <code>convenio</code>,{" "}
                <code>duracao</code>, <code>status</code>, <code>observacoes</code>.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-muted-foreground">Precisa do modelo?</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 font-medium underline flex items-center gap-1"
                  onClick={downloadTemplate}
                >
                  <Download className="size-3" />
                  Baixar modelo (.xlsx)
                </Button>
              </div>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 my-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="block w-full text-sm file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-primary file:text-primary-foreground file:cursor-pointer"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />

            {rows.length > 0 && (
              <div className="border rounded-md max-h-[300px] overflow-y-auto">
                <div className="px-3 py-2 text-sm bg-muted sticky top-0 border-b">
                  <strong>{fileName}</strong> — {rows.length} agendamentos prontos (mostrando os 5
                  primeiros)
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Paciente</TableHead>
                      <TableHead>Data/Hora</TableHead>
                      <TableHead>Telefone</TableHead>
                      <TableHead>Serviço</TableHead>
                      <TableHead>Convênio</TableHead>
                      <TableHead>Duração</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{r.nome_paciente}</TableCell>
                        <TableCell>
                          {new Date(r.data_hora).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </TableCell>
                        <TableCell>{r.telefone_paciente ?? "—"}</TableCell>
                        <TableCell>{r.servico ?? "—"}</TableCell>
                        <TableCell>{r.convenio ?? "—"}</TableCell>
                        <TableCell>{r.duracao ? `${r.duracao} min` : "—"}</TableCell>
                        <TableCell className="capitalize">{r.status ?? "agendado"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={importing}>
              Cancelar
            </Button>
            <Button onClick={handleImport} disabled={!rows.length || importing}>
              {importing ? (
                <>
                  <Loader2 className="size-4 mr-2 animate-spin" />
                  {progressText || "Importando..."}
                </>
              ) : (
                `Importar ${rows.length || ""} agendamentos`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
