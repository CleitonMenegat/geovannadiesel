import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    // Supabase auth callback handles session exchange automatically on the client side.
    // We just need to check if the session is active and redirect to dashboard.
    const checkSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        toast.error("Erro na autenticação: " + error.message);
        navigate({ to: "/login", replace: true });
      } else if (data.session) {
        toast.success("Login realizado com sucesso!");
        navigate({ to: "/dashboard", replace: true });
      } else {
        // Fallback if no session was established
        navigate({ to: "/login", replace: true });
      }
    };

    checkSession();
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground p-6">
      <div className="flex flex-col items-center gap-4 max-w-md text-center">
        <Loader2 className="size-8 animate-spin text-primary" />
        <div className="font-semibold text-lg">Processando login...</div>
        <p className="text-sm text-muted-foreground">Autenticando com sua conta Google.</p>
      </div>
    </div>
  );
}
