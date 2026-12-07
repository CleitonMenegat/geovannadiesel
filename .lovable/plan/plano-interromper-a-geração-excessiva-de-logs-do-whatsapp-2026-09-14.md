# Plano: interromper a geração excessiva de logs do WhatsApp

## Diagnóstico confirmado
- O histórico já contém **332.627 registros**: somente **311 sucessos** e **332.316 falhas**.
- **311.623 falhas** informam `Token da instância não fornecido` e **20.693** informam `Token inválido`.
- O agendador automático executa **a cada minuto**.
- Quando um envio falha, o sistema grava a falha, mas só impede nova tentativa quando encontra um envio bem-sucedido. Assim, cada agendamento com erro é tentado e registrado novamente a cada minuto.
- Existem apenas **221 combinações repetidas de perfil/agendamento**, responsáveis por **332.224 registros excedentes**; uma única combinação chegou a **3.342 tentativas**.
- O perfil **Aviso Unimed 7 dias antes** concentra **303.218 registros**.

## Correção
1. **Impedir repetição contínua**
   - Antes de enviar, consultar a tentativa mais recente do mesmo perfil e agendamento.
   - Não repetir imediatamente uma falha idêntica.
   - Aplicar intervalo progressivo entre novas tentativas e limitar a quantidade de tentativas por agendamento.
   - Manter o bloqueio definitivo quando houver envio bem-sucedido.

2. **Controlar o volume do processamento**
   - Manter a verificação frequente dos horários, mas processar somente mensagens realmente pendentes.
   - Evitar que falhas de configuração da W-API gerem milhares de chamadas e registros.
   - Registrar um resumo da execução, sem criar uma linha repetida para cada minuto de indisponibilidade.

3. **Limpar o excesso já criado**
   - Preservar todos os sucessos.
   - Preservar a falha mais recente de cada combinação de perfil e agendamento.
   - Remover somente as falhas duplicadas, estimadas atualmente em mais de **332 mil linhas excedentes**.

4. **Validar**
   - Confirmar que a W-API conectada envia normalmente.
   - Simular uma falha e verificar que ela não volta a gerar registros a cada minuto.
   - Conferir o total de registros antes e depois da limpeza.
   - Validar envios automáticos, lista de contatos e painel de armazenamento.

## Resultado esperado
- O histórico deixa de crescer descontroladamente quando a W-API estiver indisponível ou configurada incorretamente.
- Permanecem os sucessos e uma evidência útil de cada falha.
- O espaço ocupado pelos logs cai significativamente, sem apagar informações necessárias para auditoria.
