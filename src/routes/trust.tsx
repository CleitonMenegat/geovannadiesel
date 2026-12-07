import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/trust")({
  component: TrustPage,
  head: () => ({
    meta: [
      { title: "Segurança e Privacidade — Revitalize Clínica" },
      {
        name: "description",
        content:
          "Como a Revitalize Clínica protege os dados de pacientes e profissionais: acessos, hospedagem, retenção e contato.",
      },
    ],
  }),
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="text-sm leading-relaxed text-muted-foreground space-y-2">{children}</div>
    </section>
  );
}

function TrustPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 py-12 space-y-10">
        <header className="space-y-3">
          <Link to="/" className="text-sm text-primary hover:underline">
            ← Voltar
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">Segurança e Privacidade</h1>
          <p className="text-sm text-muted-foreground">
            Esta página é mantida pela equipe responsável pela Revitalize Clínica para responder
            dúvidas comuns sobre segurança, privacidade e tratamento dos dados utilizados no
            sistema. O conteúdo é editorial e não representa certificação independente.
          </p>
        </header>

        <Section title="Acesso e autenticação">
          <p>
            O acesso ao sistema é feito mediante cadastro e autenticação individual. Cada usuário
            possui um papel (administrador ou recepcionista), e a aprovação de novos cadastros é
            realizada por um administrador antes da liberação do acesso.
          </p>
          <p>
            As sessões utilizam tokens gerenciados pela plataforma de autenticação e expiram
            automaticamente.
          </p>
        </Section>

        <Section title="Hospedagem e infraestrutura">
          <p>
            A aplicação é hospedada em infraestrutura gerenciada pela Lovable Cloud, que provê
            banco de dados, autenticação e armazenamento de arquivos com criptografia em trânsito
            (HTTPS/TLS) e em repouso aplicada pelo provedor.
          </p>
        </Section>

        <Section title="Dados coletados e finalidade">
          <p>
            O sistema armazena dados necessários ao agendamento clínico: nome, telefone, e-mail,
            data de nascimento, convênio e observações dos pacientes; e dados dos profissionais
            cadastrados (nome e contato). Esses dados são usados exclusivamente para a operação
            da agenda e a comunicação com pacientes.
          </p>
        </Section>

        <Section title="Controle de acesso aos dados">
          <p>
            Políticas de segurança a nível de linha (Row Level Security) restringem o acesso ao
            banco de dados. Credenciais sensíveis (tokens de integração com WhatsApp e Google)
            são acessíveis apenas a administradores. Cada usuário só visualiza o próprio perfil,
            exceto administradores, que gerenciam toda a equipe.
          </p>
        </Section>

        <Section title="Integrações de terceiros">
          <p>
            Quando habilitadas pelo administrador, a clínica pode integrar com:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Google Agenda — para sincronização de eventos da agenda.</li>
            <li>WhatsApp Business — para envio de lembretes e confirmações.</li>
          </ul>
          <p>
            As integrações usam credenciais fornecidas pela própria clínica e podem ser
            desconectadas a qualquer momento nas configurações.
          </p>
        </Section>

        <Section title="Retenção e exclusão">
          <p>
            Os dados são mantidos enquanto a conta da clínica estiver ativa. Solicitações de
            exclusão de dados de pacientes podem ser feitas diretamente pelo administrador no
            sistema, ou por solicitação ao contato abaixo.
          </p>
        </Section>

        <Section title="Contato">
          <p>
            Para dúvidas, solicitações relacionadas a dados pessoais ou reporte de
            vulnerabilidades, entre em contato com o administrador da clínica responsável por
            esta instalação do sistema.
          </p>
        </Section>

        <footer className="pt-6 border-t text-xs text-muted-foreground">
          Última atualização: junho de 2026.
        </footer>
      </div>
    </div>
  );
}
