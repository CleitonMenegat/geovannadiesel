import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { exchangeGmailCode } from "@/lib/gcal.functions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/auth/gmail-callback")({
  ssr: false,
  component: GmailCallbackPage,
});

function GmailCallbackPage() {
  const navigate = useNavigate();
  const exchangeCodeFn = useServerFn(exchangeGmailCode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const code = searchParams.get("code");
    const oauthError = searchParams.get("error");
    if (oauthError) {
      setErrorMsg("O Google recusou a autorização: " + oauthError);
      return;
    }
    if (!code) {
      setErrorMsg("Nenhum código de autorização fornecido.");
      toast.error("Erro na autenticação do Google: Código ausente.");
      const timer = setTimeout(() => {
        navigate({ to: "/settings", replace: true });
      }, 3000);
      return () => clearTimeout(timer);
    }


    async function handleExchange() {
      try {
        // A troca exige sessão do app. Se a aba nova não estiver logada,
        // manda para o login e volta para cá depois.
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) {
          const next = window.location.pathname + window.location.search;
          window.location.replace("/login?next=" + encodeURIComponent(next));
          return;
        }

        const res = await exchangeCodeFn({
          data: {
            code: code as string,
            redirectUri: window.location.origin + "/auth/gmail-callback",
          },
        });
        if (res && typeof res === "object" && "ok" in res && res.ok) {
          toast.success("Gmail conectado com sucesso!");
          navigate({ to: "/settings", replace: true });
        } else {
          throw new Error("Resposta inválida do servidor.");
        }
      } catch (err) {
        console.error(err);
        const errMsg = err instanceof Error ? err.message : "Falha na troca de código OAuth.";
        setErrorMsg(errMsg);
        toast.error("Erro ao conectar Gmail: " + errMsg);
        setTimeout(() => {
          navigate({ to: "/settings", replace: true });
        }, 5000);
      }
    }

    handleExchange();
  }, [navigate, exchangeCodeFn]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-foreground p-6">
      <div className="flex flex-col items-center gap-4 max-w-md text-center">
        {errorMsg ? (
          <>
            <div className="text-red-500 font-semibold text-lg">Erro na Conexão</div>
            <p className="text-sm text-muted-foreground">{errorMsg}</p>
            <p className="text-xs text-muted-foreground mt-2">
              Redirecionando de volta para as configurações...
            </p>
          </>
        ) : (
          <>
            <Loader2 className="size-8 animate-spin text-primary" />
            <div className="font-semibold text-lg">Conectando ao Gmail...</div>
            <p className="text-sm text-muted-foreground">
              Processando a autorização do Google, por favor aguarde.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
