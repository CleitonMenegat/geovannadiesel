# Corrigir listagem padrão de agendamentos

## Diagnóstico
Quando as datas ficam vazias, a tela monta a data atual como `dd/mm/aaaa`, mas a conversão espera `aaaa-mm-dd`. Isso gera uma data inválida, a consulta falha silenciosamente e a lista aparece incompleta ou vazia.

## Alteração
- Gerar o início do dia atual no formato correto, considerando o horário de Brasília.
- Manter sem limite final quando a data final estiver vazia, trazendo todos os agendamentos de hoje em diante.
- Exibir uma falha de consulta corretamente em vez de tratá-la como lista vazia.
- Validar a quantidade exibida contra os registros existentes e testar a tela autenticada.
