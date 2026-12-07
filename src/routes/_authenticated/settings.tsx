import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ImportAgendaButton } from "@/components/import-agenda-button";
import { ImportPatientsButton } from "@/components/import-patients-button";
import { toast } from "sonner";
import {
  Download,
  Loader2,
  ShieldCheck,
  Upload,
  UserCheck,
  XCircle,
  Trash2,
  MessageSquare,
  Database,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  testGoogleCalendar,
  listGoogleCalendars,
  getGmailAuthUrl,
  disconnectGmail,
} from "@/lib/gcal.functions";
import {
  testWhatsAppConnection,
  sendWhatsAppTestMessage,
  getMessageLogStats,
  clearMessageLogs,
  getStorageOverview,
  previewMessageLogCleanup,
} from "@/lib/whatsapp.functions";
// Connection functions removed for official API
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const { data } = useQuery({
    queryKey: ["clinic_settings"],
    queryFn: async () =>
      (await supabase.from("clinic_settings").select("*").limit(1).maybeSingle()).data,
  });
  const DEFAULT_GMAIL_CLIENT_ID = "40294989754-1gr491epsf4bgv7dnblbjs9boan5cgno.apps.googleusercontent.com";
  const DEFAULT_GMAIL_CLIENT_SECRET = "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";

  const [form, setForm] = useState({
    nome_clinica: "",
    telefone: "",
    google_calendar_enabled: false,
    google_calendar_id: "",
    google_contacts_calendar_id: "",
    gmail_email: "",
    gmail_connected: false,
    gmail_client_id: DEFAULT_GMAIL_CLIENT_ID,
    gmail_client_secret: DEFAULT_GMAIL_CLIENT_SECRET,
    whatsapp_api_url: "",
    whatsapp_api_key: "",
    whatsapp_session: "",
  });

  useEffect(() => {
    if (data) {
      const validClientId =
        data.gmail_client_id && !data.gmail_client_id.includes("ruk67k3d2tc8e2te3")
          ? data.gmail_client_id
          : DEFAULT_GMAIL_CLIENT_ID;
      const validClientSecret = data.gmail_client_secret || DEFAULT_GMAIL_CLIENT_SECRET;

      setForm({
        nome_clinica: data.nome_clinica ?? "",
        telefone: data.telefone ?? "",
        google_calendar_enabled: data.google_calendar_enabled ?? false,
        google_calendar_id: data.google_calendar_id ?? "",
        google_contacts_calendar_id: data.google_contacts_calendar_id ?? "",
        gmail_email: data.gmail_email ?? "",
        gmail_connected: data.gmail_connected ?? false,
        gmail_client_id: validClientId,
        gmail_client_secret: validClientSecret,
        whatsapp_api_url: data.whatsapp_api_url ?? "",
        whatsapp_api_key: data.whatsapp_api_key ?? "",
        whatsapp_session: data.whatsapp_session ?? "",
      });
    }
  }, [data]);

  const listCalendarsFn = useServerFn(listGoogleCalendars);
  const getAuthUrl = useServerFn(getGmailAuthUrl);
  const disconnectFn = useServerFn(disconnectGmail);

  // O Google bloqueia o consentimento dentro de iframes (erro 403) e o domínio do
  // preview não está autorizado no console — usa sempre a URL pública em nova aba.
  const PUBLIC_APP_URL = "https://revitalizeclinica.lovable.app";
  const getRedirectUri = () => {
    if (typeof window === "undefined") return `${PUBLIC_APP_URL}/auth/gmail-callback`;
    const inIframe = window.top !== window.self;
    const origin = inIframe ? PUBLIC_APP_URL : window.location.origin;
    return `${origin}/auth/gmail-callback`;
  };


  // Quando o preview roda em iframe sem permissão de popup, o window.open é
  // bloqueado e o Google recusa carregar dentro do iframe (403). Nesse caso
  // guardamos a URL e mostramos um link para o usuário abrir manualmente.
  const [googleAuthUrl, setGoogleAuthUrl] = useState<string | null>(null);

  const startGoogleAuth = async () => {
    // Abre a aba durante o clique para não ser bloqueada. Não use "noopener"
    // aqui: alguns navegadores retornam null mesmo com a aba aberta e ela fica
    // permanentemente em about:blank. O vínculo é removido antes do redirecionamento.
    const tab = window.open("", "_blank");
    try {
      const res = await getAuthUrl({ data: { redirectUri: getRedirectUri() } });
      if (res && typeof res === "object" && "url" in res && typeof res.url === "string") {
        setGoogleAuthUrl(res.url);
        if (tab && !tab.closed) {
          tab.opener = null;
          tab.location.replace(res.url);
          return;
        }
        const inIframe = window.top !== window.self;
        if (!inIframe) {
          window.location.href = res.url;
          return;
        }
        toast.info("Clique em “Abrir login do Google” para continuar.");
      } else {
        tab?.close();
        toast.error("Não foi possível obter a URL de autenticação.");
      }
    } catch (err) {
      tab?.close();
      toast.error(
        err instanceof Error ? err.message : "Erro ao obter URL de autenticação do Google.",
      );
    }
  };


  const { data: calendarsData, isLoading: isLoadingCalendars } = useQuery({
    queryKey: ["google_calendars", form.google_calendar_enabled],
    queryFn: async () => {
      if (!form.google_calendar_enabled) {
        return { ok: false, error: null, calendars: [] };
      }
      const res = await listCalendarsFn();
      if ("error" in res) {
        return { ok: false, error: res.error as string, calendars: [] };
      }
      return { ok: true, error: null, calendars: res.calendars || [] };
    },
    enabled: !!form.google_calendar_enabled,
  });

  if (!isAdmin)
    return (
      <p className="text-sm text-muted-foreground">
        Apenas administradores podem acessar configurações.
      </p>
    );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasAnyWhatsAppField = Boolean(
      form.whatsapp_api_url || form.whatsapp_api_key || form.whatsapp_session,
    );
    if (hasAnyWhatsAppField && (!form.whatsapp_api_key.trim() || !form.whatsapp_session.trim())) {
      toast.error("Informe o token e o Instance ID da W-API.");
      return;
    }
    let error;
    if (!data) {
      const { error: insertError } = await supabase.from("clinic_settings").insert(form);
      error = insertError;
    } else {
      const { error: updateError } = await supabase
        .from("clinic_settings")
        .update(form)
        .eq("id", data.id);
      error = updateError;
    }
    if (error) return toast.error(error.message);
    toast.success("Configurações salvas");
    qc.invalidateQueries({ queryKey: ["clinic_settings"] });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground">Perfil da clínica e integrações.</p>
      </div>
      <form onSubmit={save} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Perfil da clínica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Nome da clínica</Label>
              <Input
                value={form.nome_clinica}
                onChange={(e) => setForm({ ...form, nome_clinica: e.target.value })}
              />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Google Agenda</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label>Sincronização ativa</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Ao ativar, novos agendamentos e edições enviarão o evento ao Google Agenda.
                </p>
              </div>
              <Switch
                checked={form.google_calendar_enabled}
                onCheckedChange={(v) => setForm({ ...form, google_calendar_enabled: v })}
              />
            </div>

            {form.google_calendar_enabled && (
              <>
                <div className="space-y-2 border-t pt-4">
                  <Label>Conta Google de Sincronização</Label>
                  {form.gmail_connected ? (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-md border bg-muted/20">
                      <div>
                        <p className="text-sm font-medium text-foreground">Conta Conectada</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{form.gmail_email || "E-mail não disponível"}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 border-destructive/20 hover:border-destructive/30"
                        onClick={async () => {
                          try {
                            const res = await disconnectFn();
                            if (res && res.ok) {
                              toast.success("Conta Google desconectada com sucesso!");
                              setForm({
                                ...form,
                                gmail_connected: false,
                                gmail_email: "",
                              });
                              qc.invalidateQueries({ queryKey: ["clinic_settings"] });
                            }
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Erro ao desconectar conta Google."
                            );
                          }
                        }}
                      >
                        Desconectar
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3 p-3 rounded-md border border-dashed bg-muted/10">
                      <p className="text-xs text-muted-foreground">
                        Nenhuma conta vinculada. Conecte sua conta Google para sincronizar o calendário de consultas e buscar contatos.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={async () => {
                          if (!form.gmail_client_id || !form.gmail_client_secret) {
                            toast.error("Por favor, preencha o Client ID e Client Secret nas configurações avançadas abaixo antes de conectar.");
                            return;
                          }
                          await startGoogleAuth();
                        }}

                      >
                        Conectar Conta Google
                      </Button>
                      {googleAuthUrl && (
                        <a
                          href={googleAuthUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs font-medium text-primary underline underline-offset-2"
                        >
                          Abrir login do Google em nova aba
                        </a>
                      )}
                    </div>
                  )}

                </div>

                <details className="group space-y-2 border-t pt-4">
                  <summary className="text-xs font-semibold text-muted-foreground cursor-pointer hover:text-foreground list-none flex items-center justify-between">
                    <span>Configurações da API do Google (Avançado)</span>
                    <span className="text-[10px] text-muted-foreground/70 group-open:rotate-180 transition-transform duration-200">▼</span>
                  </summary>
                  <div className="space-y-4 pt-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Google Client ID</Label>
                        <Input
                          className="h-8 text-xs mt-1"
                          value={form.gmail_client_id}
                          onChange={(e) => setForm({ ...form, gmail_client_id: e.target.value })}
                          placeholder="seu-client-id.apps.googleusercontent.com"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Google Client Secret</Label>
                        <Input
                          type="password"
                          className="h-8 text-xs mt-1"
                          value={form.gmail_client_secret}
                          onChange={(e) => setForm({ ...form, gmail_client_secret: e.target.value })}
                          placeholder="seu-client-secret"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-normal">
                      Crie um aplicativo web na console de desenvolvedores do Google (Google Cloud Console). Adicione como URL de redirecionamento autorizado:<br />
                      <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono text-[10px] select-all block mt-1 border p-1">
                        {getRedirectUri()}
                      </code>
                      Lembre-se de clicar em "Salvar configurações" antes de conectar.
                    </p>
                  </div>
                </details>

                <div className="border-t pt-4"></div>

                {isLoadingCalendars ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                    <Loader2 className="size-4 animate-spin" />
                    Carregando agendas disponíveis...
                  </div>
                ) : calendarsData?.ok &&
                  calendarsData.calendars &&
                  calendarsData.calendars.length > 0 ? (
                  <div className="space-y-4 border-t pt-4">
                    <div className="space-y-2">
                      <Label>Agenda de Agendamentos (Consultas)</Label>
                      <Select
                        value={form.google_calendar_id || "primary"}
                        onValueChange={(v) => setForm({ ...form, google_calendar_id: v })}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecione um calendário" />
                        </SelectTrigger>
                        <SelectContent>
                          {calendarsData.calendars.map(
                            (cal: { id: string; summary: string; primary?: boolean }) => (
                              <SelectItem key={cal.id} value={cal.id}>
                                {cal.summary} {cal.primary ? "(Principal)" : ""}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Os agendamentos da clínica serão sincronizados como eventos neste
                        calendário.
                      </p>
                      <GoogleCalendarTest
                        calendarId={form.google_calendar_id}
                        label="agenda de agendamentos"
                      />
                    </div>

                    <div className="space-y-2 border-t pt-4">
                      <Label>Agenda de Contatos/Pacientes</Label>
                      <Select
                        value={form.google_contacts_calendar_id || "primary"}
                        onValueChange={(v) => setForm({ ...form, google_contacts_calendar_id: v })}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecione um calendário" />
                        </SelectTrigger>
                        <SelectContent>
                          {calendarsData.calendars.map(
                            (cal: { id: string; summary: string; primary?: boolean }) => (
                              <SelectItem key={cal.id} value={cal.id}>
                                {cal.summary} {cal.primary ? "(Principal)" : ""}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        O botão "Sincronizar Google" na tela de pacientes buscará contatos deste
                        calendário.
                      </p>
                      <GoogleCalendarTest
                        calendarId={form.google_contacts_calendar_id}
                        label="agenda de contatos"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 border-t pt-4">
                    {calendarsData?.error && (
                      <div className="p-3 text-xs bg-amber-500/10 border border-amber-500/20 rounded-md text-amber-500/90">
                        Não foi possível carregar as agendas da conta conectada (
                        {calendarsData.error}). Por favor, insira os IDs manualmente abaixo.
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>ID da Agenda de Agendamentos (Consultas)</Label>
                      <Input
                        value={form.google_calendar_id}
                        onChange={(e) => setForm({ ...form, google_calendar_id: e.target.value })}
                        placeholder="primary ou ID do calendário"
                      />
                      <p className="text-xs text-muted-foreground">
                        Use <code>primary</code> para a agenda principal ou cole o ID de outro
                        calendário.
                      </p>
                      <GoogleCalendarTest
                        calendarId={form.google_calendar_id}
                        label="agenda de agendamentos"
                      />
                    </div>

                    <div className="space-y-2 border-t pt-4">
                      <Label>ID da Agenda de Contatos/Pacientes</Label>
                      <Input
                        value={form.google_contacts_calendar_id}
                        onChange={(e) =>
                          setForm({ ...form, google_contacts_calendar_id: e.target.value })
                        }
                        placeholder="primary ou ID do calendário"
                      />
                      <p className="text-xs text-muted-foreground">
                        Use <code>primary</code> para a agenda principal ou cole o ID de outro
                        calendário.
                      </p>
                      <GoogleCalendarTest
                        calendarId={form.google_contacts_calendar_id}
                        label="agenda de contatos"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
        {/* Gmail Configuração ocultado temporariamente
        {false && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Gmail Configuração</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Google Client ID</Label>
                <Input
                  value={form.gmail_client_id}
                  onChange={(e) => setForm({ ...form, gmail_client_id: e.target.value })}
                  placeholder="seu-client-id.apps.googleusercontent.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Google Client Secret</Label>
                <Input
                  type="password"
                  value={form.gmail_client_secret}
                  onChange={(e) => setForm({ ...form, gmail_client_secret: e.target.value })}
                  placeholder="seu-client-secret"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                {!form.gmail_connected ? (
                  <>
                    <Button
                      type="button"
                      onClick={() => startGoogleAuth()}
                      disabled={!form.google_calendar_enabled}
                    >
                      Conectar ao Gmail
                    </Button>
                    {googleAuthUrl && (
                      <a
                        href={googleAuthUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="self-center text-xs font-medium text-primary underline underline-offset-2"
                      >
                        Abrir login do Google em nova aba
                      </a>
                    )}
                  </>
                ) : (

                  <Button
                    type="button"
                    variant="destructive"
                    onClick={async () => {
                      try {
                        const res = await disconnectFn();
                        if (res && res.ok) {
                          toast.success("Conta Gmail desconectada com sucesso!");
                          setForm({
                            ...form,
                            gmail_connected: false,
                          });
                          qc.invalidateQueries({ queryKey: ["clinic_settings"] });
                        }
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Erro ao desconectar conta Gmail.",
                        );
                      }
                    }}
                  >
                    Desconectar Gmail
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )*/}

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="size-4 text-primary" /> Integração WhatsApp (W-API)
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Informe os dados da sua instância na W-API para enviar mensagens pelo seu próprio
              número conectado via QR Code.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Host da W-API</Label>
              <Input
                value={form.whatsapp_api_url}
                onChange={(e) => setForm({ ...form, whatsapp_api_url: e.target.value })}
                placeholder="https://api.w-api.app"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Deixe em branco para usar o padrão{" "}
                <code className="font-mono">https://api.w-api.app</code>.
              </p>
            </div>
            <div>
              <Label>Token da instância</Label>
              <Input
                type="password"
                value={form.whatsapp_api_key}
                onChange={(e) => setForm({ ...form, whatsapp_api_key: e.target.value })}
                placeholder="Token gerado no painel da W-API"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Enviado com autenticação segura Bearer.
              </p>
            </div>
            <div>
              <Label>Instance ID</Label>
              <Input
                value={form.whatsapp_session}
                onChange={(e) => setForm({ ...form, whatsapp_session: e.target.value })}
                placeholder="Ex: ABC123-XYZ456"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Identificador da instância exibido no painel da W-API.
              </p>
            </div>

            <WhatsAppConnectionTest
              apiUrl={form.whatsapp_api_url}
              apiKey={form.whatsapp_api_key}
              session={form.whatsapp_session}
            />
          </CardContent>
        </Card>


        <Button type="submit">Salvar configurações</Button>
      </form>

      {/* WhatsAppConnectionCard removed */}
      <UserApprovalsCard />
      <ImportDataCard />
      <BackupCard />
      <StorageUsageCard />
      <MessageLogCleanupCard />
    </div>
  );
}

function GoogleCalendarTest({ calendarId, label }: { calendarId: string; label: string }) {
  const testFn = useServerFn(testGoogleCalendar);
  const mut = useMutation({
    mutationFn: () => testFn({ data: { calendarId } }),
    onSuccess: (resAny) => {
      const res = resAny as {
        ok: boolean;
        message?: string;
        summary?: string;
        id?: string;
        durationMs?: number;
      };
      if (!res.ok) return toast.error(res.message ?? "Sincronização desativada");
      toast.success(
        `Conexão bem sucedida com a ${label}: ${res.summary ?? res.id} (${res.durationMs}ms)`,
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <div className="rounded-md border bg-muted/30 p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-xs text-muted-foreground">
        Valide a conexão com a {label}. Salve as configurações antes de testar.
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => mut.mutate()}
        disabled={mut.isPending}
      >
        {mut.isPending ? (
          <>
            <Loader2 className="size-4 mr-1 animate-spin" /> Testando...
          </>
        ) : (
          "Testar conexão"
        )}
      </Button>
    </div>
  );
}

const BACKUP_TABLES = [
  "appointments",
  "clinic_settings",
  "convenios",
  "patients",
  "profiles",
  "service_types",
  "user_roles",
  "whatsapp_templates",
] as const;

function BackupCard() {
  const { isAdmin } = useAuth();
  const [progress, setProgress] = useState<string | null>(null);

  const exportMut = useMutation({
    mutationFn: async () => {
      const dump: Record<string, unknown[]> = {};
      const counts: Record<string, number> = {};
      for (const table of BACKUP_TABLES) {
        setProgress(`Exportando ${table}...`);
        const { data, error } = await supabase.from(table).select("*");
        if (error) throw new Error(`${table}: ${error.message}`);
        dump[table] = data ?? [];
        counts[table] = data?.length ?? 0;
      }
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        counts,
        tables: dump,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      a.href = url;
      a.download = `backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return counts;
    },
    onSuccess: (counts) => {
      setProgress(null);
      const total = Object.values(counts).reduce((s, n) => s + n, 0);
      toast.success(`Backup gerado (${total} registros)`);
    },
    onError: (err: Error) => {
      setProgress(null);
      toast.error(err.message || "Falha ao gerar backup");
    },
  });

  if (!isAdmin) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Backup do projeto</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Exporta todos os dados do sistema (pacientes, agendamentos, convênios, serviços,
          templates, configurações e usuários) em um único arquivo JSON. Guarde em local seguro.
        </p>
        <div className="flex flex-wrap gap-1">
          {BACKUP_TABLES.map((t) => (
            <Badge key={t} variant="secondary" className="font-mono text-[10px]">
              {t}
            </Badge>
          ))}
        </div>
        <Button onClick={() => exportMut.mutate()} disabled={exportMut.isPending}>
          {exportMut.isPending ? (
            <>
              <Loader2 className="size-4 mr-1 animate-spin" /> {progress ?? "Exportando..."}
            </>
          ) : (
            <>
              <Download className="size-4 mr-1" /> Exportar backup (JSON)
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

function UserApprovalsCard() {
  const { isAdmin, user } = useAuth();
  const qc = useQueryClient();
  const [selectedRoles, setSelectedRoles] = useState<Record<string, "admin" | "receptionist">>({});

  const { data: profiles, isLoading } = useQuery({
    queryKey: ["all-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, approved, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: isAdmin,
  });

  const { data: roles } = useQuery({
    queryKey: ["all-roles"],
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("user_id, role");
      return data ?? [];
    },
    enabled: isAdmin,
  });

  const setApproval = useMutation({
    mutationFn: async ({
      id,
      approved,
      role,
    }: {
      id: string;
      approved: boolean;
      role?: "admin" | "receptionist";
    }) => {
      const { error: pErr } = await supabase.from("profiles").update({ approved }).eq("id", id);
      if (pErr) throw pErr;

      if (approved && role) {
        const { data: existingRoles, error: rErr } = await supabase
          .from("user_roles")
          .select("id")
          .eq("user_id", id);
        if (rErr) throw rErr;

        if (existingRoles && existingRoles.length > 0) {
          const { error: uErr } = await supabase
            .from("user_roles")
            .update({ role })
            .eq("user_id", id);
          if (uErr) throw uErr;
        } else {
          const { error: iErr } = await supabase.from("user_roles").insert({ user_id: id, role });
          if (iErr) throw iErr;
        }
      }
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.approved ? "Usuário atualizado" : "Acesso revogado");
      qc.invalidateQueries({ queryKey: ["all-profiles"] });
      qc.invalidateQueries({ queryKey: ["all-roles"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteUser = useMutation({
    mutationFn: async (id: string) => {
      const { error: rErr } = await supabase.from("user_roles").delete().eq("user_id", id);
      if (rErr) throw rErr;
      const { error: pErr } = await supabase.from("profiles").delete().eq("id", id);
      if (pErr) throw pErr;
    },
    onSuccess: () => {
      toast.success("Usuário excluído com sucesso");
      qc.invalidateQueries({ queryKey: ["all-profiles"] });
      qc.invalidateQueries({ queryKey: ["all-roles"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleDeleteUser = (id: string) => {
    if (confirm("Deseja realmente excluir este usuário? Esta ação não poderá ser desfeita.")) {
      deleteUser.mutate(id);
    }
  };

  if (!isAdmin) return null;

  const roleOf = (uid: string) => roles?.find((r) => r.user_id === uid)?.role ?? "—";
  const pending = profiles?.filter((p) => !p.approved) ?? [];
  const approved = profiles?.filter((p) => p.approved) ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="size-4" /> Aprovação de usuários
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">
          Novos cadastros ficam pendentes até serem aprovados aqui. Usuários não aprovados não
          conseguem acessar o sistema.
        </p>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-sm font-medium">Pendentes</h3>
            <Badge variant="secondary">{pending.length}</Badge>
          </div>
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Carregando...</p>
          ) : pending.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum usuário aguardando aprovação.</p>
          ) : (
            <ul className="space-y-2">
              {pending.map((p) => {
                const dbRole = roleOf(p.id);
                const currentRole =
                  selectedRoles[p.id] ||
                  (dbRole !== "—" ? (dbRole as "admin" | "receptionist") : "receptionist");
                return (
                  <li
                    key={p.id}
                    className="flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{p.full_name}</div>
                      <div className="text-xs text-muted-foreground">
                        cadastrado {new Date(p.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        value={currentRole}
                        onValueChange={(val: "admin" | "receptionist") =>
                          setSelectedRoles((prev) => ({ ...prev, [p.id]: val }))
                        }
                      >
                        <SelectTrigger className="w-[130px] h-8 text-xs">
                          <SelectValue placeholder="Selecione o papel" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="receptionist">Recepcionista</SelectItem>
                          <SelectItem value="admin">Administrador</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() =>
                          setApproval.mutate({
                            id: p.id,
                            approved: true,
                            role: currentRole,
                          })
                        }
                        disabled={setApproval.isPending}
                      >
                        <UserCheck className="size-4 mr-1" /> Aprovar
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-8 text-xs"
                        onClick={() => handleDeleteUser(p.id)}
                        disabled={deleteUser.isPending}
                      >
                        <Trash2 className="size-4 mr-1" /> Excluir
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-sm font-medium">Aprovados</h3>
            <Badge variant="secondary">{approved.length}</Badge>
          </div>
          {approved.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum usuário aprovado.</p>
          ) : (
            <ul className="space-y-2">
              {approved.map((p) => {
                const isSelf = p.id === user?.id;
                const role = roleOf(p.id);
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-md border p-2 text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-medium truncate">
                        {p.full_name}{" "}
                        {isSelf && <span className="text-xs text-muted-foreground">(você)</span>}
                      </div>
                      {isSelf ? (
                        <div className="text-xs text-muted-foreground">
                          {role === "admin" ? "Administrador" : "Recepcionista"}
                        </div>
                      ) : (
                        <Select
                          value={
                            role === "admin" || role === "receptionist" ? role : "receptionist"
                          }
                          onValueChange={(val: "admin" | "receptionist") =>
                            setApproval.mutate({
                              id: p.id,
                              approved: true,
                              role: val,
                            })
                          }
                          disabled={setApproval.isPending}
                        >
                          <SelectTrigger className="w-[140px] h-7 text-xs">
                            <SelectValue placeholder="Selecione o papel" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="receptionist">Recepcionista</SelectItem>
                            <SelectItem value="admin">Administrador</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf || role === "admin" || setApproval.isPending}
                        onClick={() => setApproval.mutate({ id: p.id, approved: false })}
                      >
                        <XCircle className="size-4 mr-1" /> Revogar
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isSelf || role === "admin" || deleteUser.isPending}
                        onClick={() => handleDeleteUser(p.id)}
                      >
                        <Trash2 className="size-4 mr-1" /> Excluir
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ImportDataCard() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const { data: convenios } = useQuery({
    queryKey: ["convenios"],
    queryFn: async () => (await supabase.from("convenios").select("*").order("nome")).data ?? [],
  });

  if (!isAdmin) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Importação de Dados (Planilha)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Importe agendamentos (agenda) ou pacientes (clientes) em lote a partir de arquivos Excel
          ou CSV de outro sistema.
        </p>
        <div className="flex flex-wrap gap-3">
          <ImportAgendaButton />
          <ImportPatientsButton
            convenios={convenios ?? []}
            onDone={() => qc.invalidateQueries({ queryKey: ["patients"] })}
          />
        </div>
      </CardContent>
    </Card>
  );
}

// Componente de teste de conexão WhatsApp (W-API)
function WhatsAppConnectionTest({
  apiUrl,
  apiKey,
  session,
}: {
  apiUrl: string;
  apiKey: string;
  session: string;
}) {
  const testConnFn = useServerFn(testWhatsAppConnection);
  const sendTestMsgFn = useServerFn(sendWhatsAppTestMessage);

  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState(
    "Olá! Este é um teste da integração de WhatsApp da clínica.",
  );
  const [testingConnection, setTestingConnection] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [connectionDetails, setConnectionDetails] = useState<{
    tested: boolean;
    success: boolean;
    sessionName?: string;
    status?: string;
    connectedNumber?: string;
    pushName?: string;
    error?: string;
  } | null>(null);

  const handleTestConnection = async () => {
    if (!session) {
      toast.error("Informe o Instance ID da W-API antes de testar.");
      return;
    }
    setTestingConnection(true);
    setConnectionDetails(null);
    try {
      const res = await testConnFn({ data: { apiUrl, apiKey, session } });
      if (res.success) {
        setConnectionDetails({
          tested: true,
          success: true,
          sessionName: res.sessionName,
          status: res.status,
          connectedNumber: res.connectedNumber,
          pushName: res.pushName,
        });
        toast.success("Conexão com a API do WhatsApp validada com sucesso!");
      } else {
        setConnectionDetails({
          tested: true,
          success: false,
          error: res.error,
        });
        toast.error(`Falha na conexão: ${res.error}`);
      }
    } catch (err) {
      setConnectionDetails({
        tested: true,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
      toast.error("Erro interno ao testar conexão.");
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSendTestMessage = async () => {
    if (!session) {
      toast.error("Informe o Instance ID da W-API antes de testar o envio.");
      return;
    }
    if (!testPhone) {
      toast.error("Por favor, informe o telefone de destino.");
      return;
    }
    setSendingMessage(true);
    try {
      const res = await sendTestMsgFn({
        data: {
          apiUrl,
          apiKey,
          session,
          to: testPhone,
          text: testMessage,
        },
      });
      if (res.success) {
        toast.success("Mensagem de teste enviada com sucesso!");
      } else {
        toast.error(`Falha ao enviar mensagem: ${res.error}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar mensagem de teste.");
    } finally {
      setSendingMessage(false);
    }
  };

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-muted-foreground">
          Valide a conexão com a instância da W-API antes de salvar.
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleTestConnection}
          disabled={testingConnection}
        >
          {testingConnection ? (
            <>
              <Loader2 className="size-4 mr-1 animate-spin" /> Testando...
            </>
          ) : (
            "Testar conexão"
          )}
        </Button>
      </div>

      {connectionDetails && (
        <div
          className={`p-3 rounded-md text-xs border ${
            connectionDetails.success
              ? "bg-green-500/10 border-green-500/20 text-green-700 dark:text-green-400"
              : "bg-destructive/10 border-destructive/20 text-destructive"
          }`}
        >
          {connectionDetails.success ? (
            <div className="space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-green-500 inline-block animate-pulse" />
                Conectado com sucesso!
              </p>
              <p>
                Instância: <strong>{connectionDetails.sessionName}</strong>
              </p>
              <p>
                Status: <strong>{connectionDetails.status}</strong>
              </p>
              {connectionDetails.connectedNumber && (
                <p>
                  Número conectado: <strong>{connectionDetails.connectedNumber}</strong>
                </p>
              )}
              {connectionDetails.pushName && (
                <p>
                  Nome: <strong>{connectionDetails.pushName}</strong>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-semibold">Erro ao conectar:</p>
              <p className="font-mono text-[11px] whitespace-pre-wrap">{connectionDetails.error}</p>
            </div>
          )}
        </div>
      )}

      {connectionDetails?.success && (
        <div className="space-y-3 rounded-md border bg-muted/40 p-3">
          <h4 className="text-xs font-semibold text-foreground">Enviar mensagem de teste</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label className="text-[10px]">Telefone com DDD (apenas números)</Label>
              <Input
                className="h-8 text-xs mt-1"
                placeholder="Ex: 5554999999999"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-[10px]">Texto do teste</Label>
              <Input
                className="h-8 text-xs mt-1"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
              />
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="w-full text-xs h-8 mt-1"
            onClick={handleSendTestMessage}
            disabled={sendingMessage || !testPhone}
          >
            {sendingMessage ? (
              <>
                <Loader2 className="size-3.5 mr-1 animate-spin" /> Enviando...
              </>
            ) : (
              "Enviar mensagem"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function StorageUsageCard() {
  const { isAdmin } = useAuth();
  const overviewFn = useServerFn(getStorageOverview);

  const { data, isLoading } = useQuery({
    queryKey: ["storage-overview"],
    queryFn: () => overviewFn(),
    enabled: isAdmin,
  });

  if (!isAdmin) return null;

  const maxGrowth = Math.max(1, ...(data?.logGrowth ?? []).map((g) => g.total));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Database className="size-4" /> Uso de espaço do banco
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Calculando uso de espaço...
          </div>
        ) : (
          <>
            <div className="text-sm text-muted-foreground">
              Espaço total das tabelas:{" "}
              <span className="font-semibold text-foreground">
                {formatBytes(data?.totalBytes ?? 0)}
              </span>
            </div>

            <div className="space-y-2">
              {(data?.tables ?? []).slice(0, 8).map((t) => (
                <div key={t.tableName} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono truncate">{t.tableName}</span>
                    <span className="text-muted-foreground shrink-0">
                      {t.totalPretty} · ~{t.rowEstimate.toLocaleString("pt-BR")} reg. ·{" "}
                      {t.percent.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(2, Math.min(100, t.percent))}%` }}
                    />
                  </div>
                </div>
              ))}
              {(data?.tables ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma tabela encontrada.</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">
                Impacto dos logs de mensagens (últimos 12 meses)
              </div>
              {(data?.logGrowth ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum log registrado no período.</p>
              ) : (
                <div className="space-y-1">
                  {(data?.logGrowth ?? []).map((g) => (
                    <div key={g.periodo} className="flex items-center gap-2 text-xs">
                      <span className="w-20 shrink-0 text-muted-foreground">
                        {new Date(`${g.periodo}T12:00:00`).toLocaleDateString("pt-BR", {
                          month: "short",
                          year: "2-digit",
                        })}
                      </span>
                      <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary/70"
                          style={{ width: `${Math.max(2, (g.total / maxGrowth) * 100)}%` }}
                        />
                      </div>
                      <span className="w-28 shrink-0 text-right text-muted-foreground">
                        {g.total} ({g.erro} erro)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MessageLogCleanupCard() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [daysInput, setDaysInput] = useState("90");

  const statsFn = useServerFn(getMessageLogStats);
  const clearFn = useServerFn(clearMessageLogs);
  const previewFn = useServerFn(previewMessageLogCleanup);

  const parsedDays = Number(daysInput);
  const isValidDays =
    daysInput.trim() !== "" &&
    Number.isInteger(parsedDays) &&
    parsedDays >= 1 &&
    parsedDays <= 3650;

  const { data: stats, isLoading: isLoadingStats } = useQuery({
    queryKey: ["whatsapp-sending-logs-stats"],
    queryFn: () => statsFn(),
    enabled: isAdmin,
  });

  const { data: preview, isFetching: isPreviewing } = useQuery({
    queryKey: ["whatsapp-sending-logs-preview", parsedDays],
    queryFn: () => previewFn({ data: { days: parsedDays } }),
    enabled: isAdmin && isValidDays,
  });

  const cleanupMut = useMutation({
    mutationFn: async () => clearFn({ data: { days: parsedDays } }),
    onSuccess: (res) => {
      toast.success(`${res.deleted} log(s) de mensagem removido(s).`);
      qc.invalidateQueries({ queryKey: ["whatsapp-sending-logs-stats"] });
      qc.invalidateQueries({ queryKey: ["whatsapp-sending-logs-preview"] });
      qc.invalidateQueries({ queryKey: ["storage-overview"] });
    },
    onError: (err: Error) => toast.error(err.message || "Falha ao limpar logs"),
  });

  if (!isAdmin) return null;

  const oldestDate = stats?.oldest ? new Date(stats.oldest).toLocaleDateString("pt-BR") : "—";
  const newestDate = stats?.newest ? new Date(stats.newest).toLocaleDateString("pt-BR") : "—";
  const toDelete = preview?.toDelete ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Trash2 className="size-4" /> Limpeza de logs de mensagens
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Defina o tempo de retenção dos logs de envio de WhatsApp. Registros mais recentes que o
          período escolhido são preservados. A limpeza automática diária usa 90 dias.
        </p>

        {isLoadingStats ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando estatísticas...
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3 text-sm">
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">Total de logs</div>
              <div className="text-lg font-semibold">{stats?.total ?? 0}</div>
            </div>
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">Mais antigo</div>
              <div className="text-lg font-semibold">{oldestDate}</div>
            </div>
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">Mais recente</div>
              <div className="text-lg font-semibold">{newestDate}</div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label className="text-xs">Retenção: remover logs com mais de (dias)</Label>
            <Input
              type="number"
              min={1}
              max={3650}
              value={daysInput}
              onChange={(e) => setDaysInput(e.target.value)}
              className="h-9 mt-1"
            />
            {!isValidDays && (
              <p className="text-xs text-destructive mt-1">
                Informe um número inteiro entre 1 e 3650 dias.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {[30, 60, 90, 180].map((d) => (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={parsedDays === d ? "default" : "outline"}
                onClick={() => setDaysInput(String(d))}
              >
                {d}d
              </Button>
            ))}
          </div>
        </div>

        <div className="rounded-md border bg-muted/30 p-3 text-sm">
          {!isValidDays ? (
            <span className="text-muted-foreground">
              Defina um período válido para ver a prévia.
            </span>
          ) : isPreviewing ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Calculando prévia...
            </span>
          ) : (
            <>
              Serão removidos <span className="font-semibold">{toDelete}</span> log(s) e
              preservados{" "}
              <span className="font-semibold">
                {Math.max(0, (stats?.total ?? 0) - toDelete)}
              </span>
              .
            </>
          )}
        </div>

        <Button
          variant="outline"
          className="text-destructive hover:bg-destructive/10 border-destructive/20 hover:border-destructive/30"
          onClick={() => {
            if (!isValidDays) return toast.error("Período de retenção inválido.");
            if (toDelete === 0) return toast.info("Nenhum log a remover neste período.");
            if (!window.confirm(`Confirmar remoção de ${toDelete} log(s) com mais de ${parsedDays} dias?`))
              return;
            cleanupMut.mutate();
          }}
          disabled={cleanupMut.isPending || !isValidDays}
        >
          {cleanupMut.isPending ? (
            <>
              <Loader2 className="size-4 mr-1 animate-spin" /> Limpando...
            </>
          ) : (
            <>
              <Trash2 className="size-4 mr-1" /> Limpar logs antigos
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

