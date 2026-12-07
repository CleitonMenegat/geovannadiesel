import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Stethoscope } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export const Route = createFileRoute("/confirmar/$token")({
  component: ConfirmPage,
});

interface ConfirmResult {
  id: string;
  scheduled_at: string;
  patient_name: string;
  service_name: string;
  status: string;
}

function ConfirmPage() {
  const { token } = Route.useParams();
  const [data, setData] = useState<ConfirmResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: res, error: err } = await supabase.rpc("get_appointment_by_token", {
        _token: token,
      });
      if (err) setError(err.message);
      else if (!res || res.length === 0) setError("Agendamento não encontrado.");
      else setData(res[0] as ConfirmResult);
      setLoading(false);
    })();
  }, [token]);

  const confirm = async () => {
    setConfirming(true);
    const { data: res, error: err } = await supabase.rpc("confirm_appointment", { _token: token });
    setConfirming(false);
    if (err) return setError(err.message);
    if (res && res[0]) setData(res[0] as ConfirmResult);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto p-3 rounded-full bg-primary/10 w-fit">
            <Stethoscope className="size-6 text-primary" />
          </div>
          <CardTitle className="mt-3">Confirmação de agendamento</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground">Carregando...</p>
          ) : error ? (
            <div className="text-center space-y-3">
              <AlertCircle className="mx-auto size-10 text-destructive" />
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
          ) : data ? (
            <div className="space-y-4">
              <div className="bg-accent rounded-lg p-4 space-y-2">
                <div>
                  <span className="text-xs text-muted-foreground">Paciente</span>
                  <div className="font-medium">{data.patient_name}</div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Serviço</span>
                  <div className="font-medium">{data.service_name ?? "—"}</div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Data e hora</span>
                  <div className="font-medium">
                    {format(new Date(data.scheduled_at), "EEEE, dd 'de' MMMM 'às' HH:mm", {
                      locale: ptBR,
                    })}
                  </div>
                </div>
              </div>
              {data.status === "confirmado" ? (
                <div className="text-center space-y-2">
                  <CheckCircle2 className="mx-auto size-12 text-success" />
                  <p className="font-medium text-success">Agendamento confirmado!</p>
                  <p className="text-xs text-muted-foreground">
                    Obrigado por confirmar sua presença.
                  </p>
                </div>
              ) : data.status === "cancelado" ? (
                <p className="text-center text-destructive text-sm">
                  Este agendamento foi cancelado.
                </p>
              ) : (
                <Button className="w-full" onClick={confirm} disabled={confirming}>
                  {confirming ? "Confirmando..." : "Confirmar presença"}
                </Button>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
