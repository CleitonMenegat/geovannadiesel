# Plano: tela de contatos do WhatsApp

## Objetivo
Criar uma tela dedicada para consultar todos os pacientes com telefone e identificar rapidamente quem nunca foi contatado, quem recebeu mensagem, quem teve falha e quem respondeu confirmando ou cancelando.

## Experiência da tela
- Adicionar **Contatos WhatsApp** ao menu principal.
- Exibir nome, telefone, status, data do último contato e origem do envio.
- Usar status claros: **Não contatado**, **Enviado**, **Falha**, **Confirmado** e **Cancelado**.
- Incluir busca por nome ou telefone e filtro por status.
- Paginar a listagem e adaptar tabela para celular sem perder informações essenciais.
- Mostrar estado vazio e carregamento seguindo o padrão visual atual.

## Registro completo dos contatos
- Ampliar o histórico atual para relacionar cada tentativa diretamente ao paciente.
- Registrar também os envios manuais, que hoje não entram no histórico, além dos automáticos já registrados.
- Guardar a resposta vinculada ao contato quando o paciente confirmar ou cancelar pelo WhatsApp.
- Aproveitar os históricos existentes, preenchendo o paciente a partir do agendamento já relacionado.

## Regras do status
- **Não contatado:** paciente sem tentativa registrada.
- **Enviado:** último envio concluído com sucesso e ainda sem resposta.
- **Falha:** tentativa mais recente não foi enviada.
- **Confirmado:** resposta positiva do paciente no WhatsApp.
- **Cancelado:** resposta negativa do paciente no WhatsApp.
- A tela usará o evento mais recente de cada paciente, preservando o histórico completo para futuras consultas.

## Integração com os fluxos existentes
- Atualizar envios individuais da Agenda e de Mensagens em Massa para informar paciente e agendamento ao registrar o contato.
- Manter o registro dos perfis automáticos e vinculá-lo ao paciente.
- Atualizar o recebimento de respostas da W-API para marcar o contato correspondente como confirmado ou cancelado.
- Invalidar/atualizar a lista após novos envios e respostas.

## Configuração W-API por API Key
- Consolidar a configuração para usar exclusivamente **API Key da instância**, enviada no cabeçalho `apikey`, em testes, status, envios manuais e automáticos.
- Remover a compatibilidade residual com token nas rotinas automáticas, evitando que uma credencial antiga seja usada por engano.
- Manter na tela de Configurações os campos Host, API Key da instância e Instance ID, com validação antes de salvar ou testar.
- Confirmar que o teste de conexão, a mensagem de teste e os disparos reais usam a mesma configuração salva.

## Detalhes técnicos
- Criar migração para evoluir `whatsapp_sending_logs` com vínculo ao paciente, origem, resposta e data da resposta; ajustar obrigatoriedade do perfil quando o envio for manual.
- Fazer backfill seguro dos logs antigos via `appointments.patient_id` e adicionar índices para consultas por paciente e data.
- Preservar RLS e permissões autenticadas existentes.
- Criar uma consulta autenticada e paginada que retorne todos os pacientes com telefone e o último evento de contato.
- Criar a rota protegida da tela e adicionar metadados próprios de título e descrição.

## Validação
- Testar os cinco status e a prioridade do evento mais recente.
- Testar envio manual, envio automático, falha, confirmação e cancelamento.
- Testar conexão e envio W-API somente com API Key, sem fallback para token.
- Verificar busca, filtros, paginação e apresentação em desktop e celular.
- Confirmar que os históricos anteriores continuam aparecendo e que o aplicativo compila sem erros.
