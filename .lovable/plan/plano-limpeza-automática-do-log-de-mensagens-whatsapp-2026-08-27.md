# Plano: Limpeza automática do log de mensagens WhatsApp

## Objetivo
Reduzir o espaço ocupado pelo histórico de envios de mensagens (`whatsapp_sending_logs`), criando retenção automática e um botão de limpeza manual nas configurações.

## Situação atual
- A tabela `public.whatsapp_sending_logs` armazena todos os envios automáticos e manuais de WhatsApp.
- Não há política de retenção, índice por data nem rotina de limpeza.
- O backend Lovable Cloud está pausado; precisa ser retomado para medição e testes.

## Passos

1. **Diagnóstico do banco**
   - Retomar o backend Lovable Cloud.
   - Verificar o tamanho da tabela `whatsapp_sending_logs` e quantidade de registros.
   - Identificar a faixa de datas dos logs mais antigos.

2. **Migration de schema**
   - Criar migration para adicionar índice em `whatsapp_sending_logs(created_at)`.
   - Criar função SQL `cleanup_old_whatsapp_logs(dias integer)` que remove registros com `created_at < now() - interval 'N days'`.
   - Garantir GRANTs corretos para `authenticated` e `service_role`.

3. **Job automático de limpeza**
   - Agendar `pg_cron` para executar `cleanup_old_whatsapp_logs(90)` todos os dias às 03:00 UTC.
   - Documentar a retenção padrão de 90 dias.

4. **Interface de configurações**
   - Adicionar na tela `/settings` uma seção "Limpeza de logs de mensagens".
   - Exibir: total de registros, data do log mais antigo, espaço estimado.
   - Botão "Limpar logs antigos" com confirmação, chamando uma server function que executa a função SQL com parâmetro escolhido (30, 60, 90 dias).

5. **Validação**
   - Executar a limpeza manual de teste em ambiente de preview.
   - Verificar redução de registros e de tamanho da tabela.
   - Confirmar que o job `pg_cron` está ativo e sem erros.

## Resultado esperado
- Logs de mensagens com mais de 90 dias são removidos automaticamente.
- O médico pode limpar logs manualmente pela tela de configurações.
- Espaço do banco reduzido e manutenção simplificada.
