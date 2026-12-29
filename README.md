# Geovanna Diesel

Resumo do Projeto — Plataforma ERP SaaS para Clínicas

A plataforma será um sistema ERP SaaS moderno para gestão de clínicas e atendimentos, desenvolvido com foco em:

 Alto desempenho

 Escalabilidade

 Modularização

 Facilidade de manutenção

 Compatibilidade com desenvolvimento por IA

 Segurança transacional

 Integração com Google Agenda

 Comunicação via WhatsApp

Tecnologias Principais

Backend

 Node.js

 TypeScript

 NestJS

 Prisma ORM

 PostgreSQL

Frontend

 React

 Next.js

 TailwindCSS

 Shadcn/UI

Infraestrutura

 Docker

 Redis

 Nginx

Principais Funcionalidades

Autenticação

 Login seguro

 Controle de permissões

 Perfis:

 Administrador

 Recepcionista

Dashboard

 Consultas do dia

 Total de pacientes

 Status dos atendimentos

 Próximos agendamentos

 Alertas do sistema

Gestão de Pacientes

 Cadastro completo

 Busca rápida

 Histórico de atendimentos

 Ficha detalhada

Agenda

 Visualização diária e futura

 Lista cronológica

 Controle de status

 Integração com WhatsApp

WhatsApp

 Mensagens individuais

 Mensagens em massa

 Templates dinâmicos

 Links automáticos

Integração Google Agenda

 OAuth Google

 Sincronização automática

 Criação e atualização de eventos

Convênios

 Cadastro e controle

 Associação com pacientes

Arquitetura do Sistema

O sistema será dividido em módulos independentes para facilitar:

 manutenção

 escalabilidade

 geração automática por IA

 reaproveitamento de código

Estrutura Técnica

Banco de Dados

 Integridade referencial

 Chaves únicas

 Auditoria

 Logs

 Soft delete

 Índices otimizados

Backend

Padrões utilizados:

 Clean Architecture

 SOLID

 DTOs

 Repository Pattern

 Services

 Controllers

 Guards

Frontend

 Componentização

 React Query

 Validação com Zod

 Lazy Loading

 Interfaces reutilizáveis

Objetivo do Projeto

Criar uma plataforma:

 rápida

 segura

 organizada

 escalável

 preparada para SaaS

 pronta para múltiplas clínicas

 otimizada para continuidade por IA sem dificuldade estrutural

Resultado Esperado

O sistema final será:

 Modular

 Moderno

 Responsivo

 Seguro

 Preparado para crescimento

 Fácil de manter

 Fácil de expandir

 Compatível com automações futuras

 Estruturado para desenvolvimento contínuo com IA

Principais características As ferramentas e funções que permitem aos usuários realizar tarefas essenciais. Base de dados entidades mestre chaves únicas fluxo transacional integridade referencial rastreabilidade completa Gestão de Agendamentos Criar, visualizar, editar e cancelar agendamentos. O formulário inclui busca dinâmica de paciente por nome (autocomplete ou via barra de rolagem), seleção de tipo de serviço, convênio e duração de 20 em 20 minutos. A listagem administrativa mostra agendamentos em tabela filtrável por nome do paciente, tipo de serviço, convênio, dados ou status. Ao salvar um novo agendamento ou alterar data/hora, o sistema também dispara a sincronização com o Google Agenda, quando configurado. Agenda Tela Agenda (Dia e Próximos Dias) Menu específico 'Agenda' na barra lateral que exibe todos os agendamentos do dia e dos próximos dias em uma lista simples. A lista mostra horário do agendamento, nome do paciente, telefone, tipo de serviço e status. Para cada linha, há um botão/ícone de envio de mensagem via WhatsApp, que abre o WhatsApp Web/App com a mensagem baseada no modelo padrão configurado no perfil da clínica (por exemplo, lembrete ou confirmação). A lista irá listar todos os pacientes agendados na data de hoje e os futuros nessa lisata Gestão de Pacientes Gerenciar lista de pacientes com dados básicos: nome, data de nascimento, telefone, e-mail e convênio principal. Permite cadastrar, editar e remover pacientes, além de pesquisar por nome e filtrar por convênio. Os dados de telefone são usados tanto na tela de agendamento quanto na lista de Agenda para disparo de mensagens via WhatsApp e envios em massa. Gestão de Tipos de serviço Os administradores podem criar, editar e excluir tipos de serviços oferecidos pela clínica (por exemplo, Consulta, Retorno). Cada tipo de serviço possui nome e duração padrão em minutos no cadastro do serviço, que é sugerido automaticamente no agendamento. Modelos de Mensagens WhatsApp Os administradores podem criar, editar e excluir modelos de mensagens para envio via WhatsApp. Cada template tem nome, tipo de mensagem e corpo de texto com suporte a variáveis dinâmicas (como {{nome_paciente}}, {{data}}, {{hora}}, {{servico}}, {{link_confirmacao}}). Interface simples com lista de variáveis clicáveis para inserir no texto e uma pré-visualização com dados de exemplo. Um modelo padrão pode ser definido para uso rápido na tela Agenda (por exemplo, 'Lembrete do dia'). Variáveis de Template e Link de Confirmação Definição das variáveis padrão disponíveis para uso nos templates de WhatsApp, incluindo nome do paciente, dados, hora, serviço, convênio, nome da clínica e link de confirmação. Cada agendamento gera (ou pode gerar sob demanda) um link único de confirmação, que ao ser acessado pelo paciente marque o agendamento como 'Confirmado' sem necessidade de login, apenas atualizando o status no sistema. Envio de em Massa Menu 'Mensagens em Massa' para enviar mensagens de WhatsApp em lote. O usuário escolhe um dado (ou intervalo de dados) de agendamento, opcionalmente filtra por tipo de serviço ou convênio, e seleciona um modelo de mensagem cadastrada. O sistema lista todos os pacientes com agendamento naquele período, mostrando nome, telefone e detalhes do agendamento. Há um botão para gerar/abrir links de WhatsApp para cada paciente, usando o template selecionado e preenchendo as variáveis dinamicamente. Para manter o MVP simples, o envio é disparado via WhatsApp Web/App (sem automação complexa), com fluxo em que o usuário confirma o envio manualmente para cada paciente na sequência. Integração com Google Agenda Permite conectar o sistema à conta do Google da clínica usando OAuth. O administrador configura uma única conta do Google e escolhe qual calendário será usado. Quando um agendamento é criado, editado (data/hora) ou cancelado no sistema, é automaticamente criado/atualizado/cancelado o evento correspondente no Google Agenda. Cada agendamento armazena o ID do evento do Google para manter a sincronização básica. A partir do painel de configuração, o administrador pode testar a conexão e ativar/desativar a sincronização globalmente. Painel de proteção Tela inicial com visão geral da clínica: total de agendamentos do dia, total de pacientes cadastrados, contagem por status (Agendado, Confirmado, Cancelado, etc.), próximos agendamentos em lista resumida e botões rápidos para 'Novo Agendamento' e 'Novo Paciente'. Também exibe um indicador visual se a integração com o Google Agenda está ativa ou com erro. Autenticação e Perfis de Usuário Sistema de login com perfis de acesso básico: Admin e Recepcionista. Admin gerencia usuários, tipos de serviço, templates de WhatsApp, configuração da integração com Google Agenda e acesso ao menu de Mensagens em Massa. Recepcionista gerencia agendamentos, pacientes, utiliza a tela Agenda e também pode acessar o envio em massa, conforme permissão definida.

Projeto ERP SaaS para Clínicas — Resumo Estruturado

Objetivo da Plataforma

Desenvolver uma plataforma ERP SaaS para clínicas médicas com foco em:

 Alto desempenho

 Segurança

 Escalabilidade

 Modularização

 Facilidade de manutenção

 Integração com Google Agenda

 Comunicação via WhatsApp

 Estrutura otimizada para desenvolvimento por IA

Principais Características

Base de Dados

Estrutura relacional robusta contendo:

 Entidades mestre

 Chaves únicas

 Fluxo transacional

 Integridade referencial

 Rastreabilidade completa

 Auditoria de dados

 Controle de alterações

Gestão de Agendamentos

Funcionalidades

 Criar agendamentos

 Visualizar agendamentos

 Editar agendamentos

 Cancelar agendamentos

Recursos

 Busca dinâmica de pacientes

 Autocomplete

 Seleção de serviço

 Seleção de convênio

 Intervalos de 20 minutos

 Filtros por:

 paciente

 serviço

 convênio

 data

 status

Integração

Ao criar ou alterar um agendamento:

 sincroniza automaticamente com Google Agenda

Agenda

Tela Agenda

Exibe:

 agendamentos do dia

 próximos dias

 ordem cronológica

Informações exibidas

 horário

 nome do paciente

 telefone

 serviço

 status

WhatsApp

Cada linha possui:

 botão de envio via WhatsApp

 abertura automática do WhatsApp Web/App

 preenchimento automático da mensagem

Gestão de Pacientes

Recursos

 Cadastro

 Edição

 Exclusão

 Pesquisa

 Filtro por convênio

Dados

 nome

 nascimento

 telefone

 e-mail

 convênio

Integração

Os telefones são utilizados:

 nos agendamentos

 mensagens individuais

 mensagens em massa

Gestão de Tipos de Serviço

Administração

Administradores podem:

 criar

 editar

 excluir serviços

Configuração

Cada serviço possui:

 nome

 duração padrão

A duração é sugerida automaticamente no agendamento.

Templates WhatsApp

Funcionalidades

 Criar templates

 Editar templates

 Excluir templates

Variáveis Dinâmicas

 {{nome_paciente}}

 {{data}}

 {{hora}}

 {{servico}}

 {{link_confirmacao}}

Recursos

 Variáveis clicáveis

 Pré-visualização

 Modelo padrão da clínica

Links de Confirmação

Cada agendamento pode gerar:

 link único de confirmação

Quando o paciente acessa:

 o status muda para Confirmado

 sem necessidade de login

Mensagens em Massa

Funcionalidades

 Seleção por período

 Filtros

 Escolha de template

 Listagem de pacientes

Fluxo

O sistema:

 gera os links WhatsApp

 preenche automaticamente as variáveis

MVP

Envio realizado via:

 WhatsApp Web

 WhatsApp App

Sem automação complexa inicialmente.

Integração Google Agenda

Recursos

 OAuth Google

 Escolha do calendário

 Sincronização automática

Eventos sincronizados

 criação

 edição

 cancelamento

Controle

Cada agendamento armazena:

 ID do evento Google

Painel Principal

Dashboard

Exibe:

 total de consultas

 total de pacientes

 status dos agendamentos

 próximos atendimentos

 alertas

 status da integração Google

Ações rápidas

 Novo Agendamento

 Novo Paciente

Autenticação e Permissões

Perfis

Administrador

Pode:

 gerenciar usuários

 gerenciar serviços

 gerenciar templates

 configurar Google Agenda

 acessar mensagens em massa

Recepcionista

Pode:

 gerenciar agenda

 gerenciar pacientes

 utilizar agenda

 enviar mensagens conforme permissão

Arquitetura Recomendada

Backend

 Node.js

 TypeScript

 NestJS

 Prisma ORM

 PostgreSQL

Frontend

 React

 Next.js

 TailwindCSS

 Shadcn/UI

Objetivo Técnico

A estrutura do sistema será preparada para:

 geração automática por IA

 fácil expansão

 baixo acoplamento

 alta performance

 modularização

 manutenção simplificada

 crescimento SaaS futuro

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://geovannadiesel.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/afc382f1-6831-434b-bc30-9c4bb1a0ab9e).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
