import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CalendarPlus,
  UserPlus,
  Users,
  CalendarCheck,
  CalendarX,
  Clock,
  LogOut,
  Cloud,
  MessageSquare,
} from "lucide-react";
import { format, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/lib/auth-context";
import { getIntegrationStatus } from "@/lib/integration-status.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  agendado: "secondary",
  confirmado: "default",
  cancelado: "destructive",
  realizado: "outline",
  faltou: "destructive",
};

function DashboardPage() {
  const { user, signOut } = useAuth();
  const today = new Date();
  const start = startOfDay(today).toISOString();
  const end = endOfDay(today).toISOString();
  const statusFn = useServerFn(getIntegrationStatus);

  const { data: integrationStatus } = useQuery({
    queryKey: ["integration-status"],
    queryFn: async () => {
      const res = await statusFn();
      return res;
    },
    refetchInterval: 30000,
  });

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", start, end],
    queryFn: async () => {
      const [todayAppts, totalPatients, statusCounts, upcoming] = await Promise.all([
        supabase
          .from("appointments")
          .select("id, status", { count: "exact" })
          .gte("scheduled_at", start)
          .lte("scheduled_at", end),
        supabase.from("patients").select("id", { count: "exact", head: true }),
        supabase
          .from("appointments")
          .select("status")
          .gte("scheduled_at", start)
          .lte("scheduled_at", end),
        supabase
          .from("appointments")
          .select("id, scheduled_at, status, patients(nome), service_types(nome)")
          .gte("scheduled_at", new Date().toISOString())
          .order("scheduled_at", { ascending: true })
          .limit(5),
      ]);

      const counts = { agendado: 0, confirmado: 0, cancelado: 0, realizado: 0, faltou: 0 };
      (statusCounts.data ?? []).forEach((r: { status: string }) => {
        counts[r.status as keyof typeof counts] =
          (counts[r.status as keyof typeof counts] ?? 0) + 1;
      });

      return {
        totalToday: todayAppts.count ?? 0,
        totalPatients: totalPatients.count ?? 0,
        counts,
        upcoming: upcoming.data ?? [],
      };
    },
  });

  const googleConnected = integrationStatus?.google.connected ?? false;
  const whatsappConnected = integrationStatus?.whatsapp.connected ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {format(today, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <Badge
              variant="outline"
              className={`flex items-center gap-1.5 text-xs ${
                googleConnected
                  ? "border-success/30 text-success bg-success/10"
                  : "border-muted-foreground/20 text-muted-foreground bg-muted/40"
              }`}
            >
              <Cloud className="size-3.5" />
              Google {googleConnected ? "conectado" : "desconectado"}
            </Badge>
            <Badge
              variant="outline"
              className={`flex items-center gap-1.5 text-xs ${
                whatsappConnected
                  ? "border-success/30 text-success bg-success/10"
                  : "border-muted-foreground/20 text-muted-foreground bg-muted/40"
              }`}
            >
              <MessageSquare className="size-3.5" />
              WhatsApp {whatsappConnected ? "conectado" : "desconectado"}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="flex-1 sm:flex-none">
            <Link to="/appointments">
              <CalendarPlus className="size-4 mr-2" />
              Novo Agendamento
            </Link>
          </Button>
          <Button variant="outline" asChild className="flex-1 sm:flex-none">
            <Link to="/patients">
              <UserPlus className="size-4 mr-2" />
              Novo Paciente
            </Link>
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden bg-gradient-to-r from-sidebar-accent/30 to-sidebar/10 border-border/80">
        <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            {user?.user_metadata?.avatar_url ? (
              <img
                src={user.user_metadata.avatar_url}
                alt="Foto do perfil"
                className="size-16 rounded-full border border-border shadow-sm"
              />
            ) : (
              <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center border text-xl font-bold text-primary">
                {(user?.user_metadata?.full_name || user?.email || "U").charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                Olá, {user?.user_metadata?.full_name || "seja bem-vindo!"}
              </h2>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void signOut()}
            className="w-full sm:w-auto"
          >
            <LogOut className="size-4 mr-2" /> Sair
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={<CalendarCheck className="size-5" />}
          label="Consultas hoje"
          value={stats?.totalToday ?? 0}
        />
        <KpiCard
          icon={<Users className="size-5" />}
          label="Pacientes cadastrados"
          value={stats?.totalPatients ?? 0}
        />
        <KpiCard
          icon={<Clock className="size-5" />}
          label="Confirmados hoje"
          value={stats?.counts.confirmado ?? 0}
          accent="success"
        />
        <KpiCard
          icon={<CalendarX className="size-5" />}
          label="Cancelados hoje"
          value={stats?.counts.cancelado ?? 0}
          accent="destructive"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Próximos atendimentos</CardTitle>
        </CardHeader>
        <CardContent>
          {!stats?.upcoming.length ? (
            <p className="text-sm text-muted-foreground">Nenhum agendamento futuro.</p>
          ) : (
            <div className="divide-y">
              {stats.upcoming.map((a) => {
                const p = a.patients as { nome: string } | null;
                const s = a.service_types as { nome: string } | null;
                return (
                  <div key={a.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-medium">{p?.nome ?? "—"}</div>
                      <div className="text-sm text-muted-foreground">
                        {s?.nome ?? "—"} ·{" "}
                        {format(new Date(a.scheduled_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                      </div>
                    </div>
                    <Badge variant={statusVariant[a.status] ?? "secondary"} className="capitalize">
                      {a.status}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  accent?: "success" | "destructive";
}) {
  const color =
    accent === "success"
      ? "text-success"
      : accent === "destructive"
        ? "text-destructive"
        : "text-primary";
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="text-3xl font-semibold mt-1">{value}</div>
          </div>
          <div className={`p-3 rounded-lg bg-accent ${color}`}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}
