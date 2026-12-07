import { useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { loadXLSX } from "@/lib/xlsx-loader";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Download, Upload } from "lucide-react";

interface ParsedRow {
  nome: string;
  telefone?: string | null;
  telefone_2?: string | null;
  email?: string | null;
  data_nascimento?: string | null;
  convenio?: string | null;
  observacoes?: string | null;
}

function normalizeKey(k: string) {
  return k
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, "_");
}

const COLUMN_MAP: Record<string, keyof ParsedRow> = {
  nome: "nome",
  paciente: "nome",
  name: "nome",
  telefone: "telefone",
  celular: "telefone",
  phone: "telefone",
  whatsapp: "telefone",
  telefone_2: "telefone_2",
  telefone2: "telefone_2",
  celular2: "telefone_2",
  phone2: "telefone_2",
  email: "email",
  "e-mail": "email",
  e_mail: "email",
  data_nascimento: "data_nascimento",
  nascimento: "data_nascimento",
  dt_nascimento: "data_nascimento",
  aniversario: "data_nascimento",
  convenio: "convenio",
  plano: "convenio",
  observacoes: "observacoes",
  obs: "observacoes",
  notas: "observacoes",
};

export function ImportPatientsButton({
  convenios,
  onDone,
}: {
  convenios: { id: string; nome: string }[];
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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
      const parsed: ParsedRow[] = raw
        .map((r: Record<string, unknown>) => {
          const out: ParsedRow = { nome: "" };
          for (const [k, v] of Object.entries(r)) {
            const key = COLUMN_MAP[normalizeKey(k)];
            if (!key) continue;
            if (key === "data_nascimento") out.data_nascimento = parseDate(v);
            else
              (out as unknown as Record<string, unknown>)[key] = v === "" ? null : String(v).trim();
          }
          return out;
        })
        .filter((r: ParsedRow) => r.nome && r.nome.trim().length > 0);
      if (!parsed.length) {
        toast.error("Nenhuma linha válida. Verifique a coluna 'nome'.");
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
    const convByName = new Map(convenios.map((c) => [c.nome.toLowerCase().trim(), c.id]));
    const payload = rows.map((r) => ({
      nome: r.nome.trim(),
      telefone: r.telefone || null,
      telefone_2: r.telefone_2 || null,
      email: r.email || null,
      data_nascimento: r.data_nascimento || null,
      observacoes: r.observacoes || null,
      convenio_id: r.convenio ? (convByName.get(r.convenio.toLowerCase().trim()) ?? null) : null,
    }));
    let ok = 0,
      fail = 0;
    for (let i = 0; i < payload.length; i += 200) {
      const chunk = payload.slice(i, i + 200);
      const { error } = await supabase.from("patients").insert(chunk as never);
      if (error) fail += chunk.length;
      else ok += chunk.length;
    }
    setImporting(false);
    if (fail) toast.error(`${ok} importados, ${fail} falharam`);
    else toast.success(`${ok} pacientes importados`);
    setOpen(false);
    setRows([]);
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
    onDone();
  };

  const downloadTemplate = async () => {
    try {
      const XLSX = await loadXLSX();
      const ws = XLSX.utils.aoa_to_sheet([
        ["nome", "telefone", "telefone_2", "email", "data_nascimento", "convenio", "observacoes"],
        [
          "Maria Silva",
          "(11) 99999-9999",
          "(11) 88888-8888",
          "maria@email.com",
          "1990-05-12",
          "Unimed",
          "Paciente exemplo",
        ],
      ]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Pacientes");
      XLSX.writeFile(wb, "modelo_pacientes.xlsx");
    } catch (err) {
      toast.error("Erro ao gerar o modelo de planilha.");
      console.error(err);
    }
  };

  return (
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
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="size-4 mr-2" />
          Importar Planilha
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar pacientes via planilha</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="text-sm text-muted-foreground">
            Formatos aceitos: .xlsx, .xls, .csv. Colunas reconhecidas: <code>nome</code>{" "}
            (obrigatório), <code>telefone</code>, <code>telefone_2</code>, <code>email</code>, <code>data_nascimento</code>,{" "}
            <code>convenio</code>, <code>observacoes</code>.
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={downloadTemplate}>
            <Download className="size-4 mr-2" />
            Baixar modelo
          </Button>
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
            <div className="border rounded-md">
              <div className="px-3 py-2 text-sm bg-muted">
                <strong>{fileName}</strong> — {rows.length} pacientes prontos (mostrando 5
                primeiros)
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Nascimento</TableHead>
                    <TableHead>Convênio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, 5).map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{r.nome}</TableCell>
                      <TableCell>{r.telefone ?? "—"}</TableCell>
                      <TableCell>{r.email ?? "—"}</TableCell>
                      <TableCell>{r.data_nascimento ?? "—"}</TableCell>
                      <TableCell>{r.convenio ?? "—"}</TableCell>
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
            {importing ? "Importando..." : `Importar ${rows.length || ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
