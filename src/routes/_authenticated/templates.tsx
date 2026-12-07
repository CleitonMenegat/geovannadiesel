import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import {
  TEMPLATE_VARIABLES,
  renderTemplate,
  hasConfirmButtonVar,
  stripConfirmButtonVar,
  CONFIRM_BUTTON_LABEL,
} from "@/lib/whatsapp";

// Connection functions removed for official API

export const Route = createFileRoute("/_authenticated/templates")({
  component: TemplatesPage,
});

interface Template {
  id?: string;
  nome: string;
  tipo: string;
  corpo: string;
  is_default: boolean;
}

function TemplatesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["whatsapp_templates"],
    queryFn: async () =>
      (await supabase.from("whatsapp_templates").select("*").order("nome")).data ?? [],
  });

  const handleSave = async (t: Template) => {
    if (t.is_default) {
      await supabase
        .from("whatsapp_templates")
        .update({ is_default: false })
        .neq("id", editing?.id ?? "00000000-0000-0000-0000-000000000000");
    }
    if (editing?.id) {
      const { error } = await supabase
        .from("whatsapp_templates")
        .update({ nome: t.nome, tipo: t.tipo, corpo: t.corpo, is_default: t.is_default })
        .eq("id", editing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase
        .from("whatsapp_templates")
        .insert({ nome: t.nome, tipo: t.tipo, corpo: t.corpo, is_default: t.is_default } as never);
      if (error) return toast.error(error.message);
    }
    toast.success("Template salvo");
    setOpen(false);
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["whatsapp_templates"] });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir template?")) return;
    const { error } = await supabase.from("whatsapp_templates").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["whatsapp_templates"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Templates WhatsApp</h1>
          <p className="text-sm text-muted-foreground">
            Modelos de mensagem com variáveis dinâmicas.
          </p>
        </div>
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
          <TemplateDialog key={editing?.id ?? "new"} template={editing} onSave={handleSave} />
        </Dialog>
      </div>

      {/* WhatsAppConnectionCard removed */}

      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Padrão</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : !data?.length ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Nenhum template.
                  </TableCell>
                </TableRow>
              ) : (
                data.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.nome}</TableCell>
                    <TableCell className="capitalize">{t.tipo}</TableCell>
                    <TableCell>{t.is_default ? "Sim" : "—"}</TableCell>
                    <TableCell>
                      <div className="flex gap-1 justify-end">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setEditing(t);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(t.id)}>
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
    </div>
  );
}

function TemplateDialog({
  template,
  onSave,
}: {
  template: Template | null;
  onSave: (t: Template) => void;
}) {
  const emptyTemplate: Template = { nome: "", tipo: "lembrete", corpo: "", is_default: false };
  const [form, setForm] = useState<Template>(template ?? emptyTemplate);

  // Recarrega o formulário sempre que o template selecionado mudar
  useEffect(() => {
    setForm(
      template
        ? {
            id: template.id,
            nome: template.nome ?? "",
            tipo: template.tipo ?? "lembrete",
            corpo: template.corpo ?? "",
            is_default: !!template.is_default,
          }
        : { nome: "", tipo: "lembrete", corpo: "", is_default: false },
    );
  }, [template]);


  const insertVar = (v: string) => {
    setForm({ ...form, corpo: form.corpo + ` {{${v}}}` });
  };

  const rendered = renderTemplate(form.corpo, {
    nome_paciente: "Maria Silva",
    data: "15/06/2026",
    hora: "14:30",
    servico: "Consulta",
    convenio: "Unimed",
    clinica: "Minha Clínica",
    link_confirmacao: "https://app.exemplo.com/confirmar/abc",
  });
  const showButton = hasConfirmButtonVar(rendered);
  const preview = stripConfirmButtonVar(rendered);


  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>{template ? "Editar template" : "Novo template"}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(form);
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Nome *</Label>
            <Input
              required
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
            />
          </div>
          <div>
            <Label>Tipo</Label>
            <Input
              value={form.tipo}
              onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              placeholder="lembrete, confirmacao..."
            />
          </div>
        </div>
        <div>
          <Label>Variáveis disponíveis (clique para inserir)</Label>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {TEMPLATE_VARIABLES.map((v) => (
              <Button
                type="button"
                key={v}
                size="sm"
                variant="outline"
                onClick={() => insertVar(v)}
              >
                {`{{${v}}}`}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label>Corpo da mensagem *</Label>
          <Textarea
            required
            rows={6}
            value={form.corpo}
            onChange={(e) => setForm({ ...form, corpo: e.target.value })}
          />
        </div>
        <div className="flex items-center justify-between">
          <Label>Definir como padrão</Label>
          <Switch
            checked={form.is_default}
            onCheckedChange={(v) => setForm({ ...form, is_default: v })}
          />
        </div>
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm">Pré-visualização</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">{preview || "—"}</p>
            {showButton && (
              <div className="rounded-md border border-dashed p-2 text-center text-sm font-medium text-primary">
                <MessageSquare className="size-4 inline mr-1" />
                {CONFIRM_BUTTON_LABEL}
              </div>
            )}
          </CardContent>

        </Card>
        <DialogFooter>
          <Button type="submit">Salvar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

// WhatsAppConnectionCard component removed
