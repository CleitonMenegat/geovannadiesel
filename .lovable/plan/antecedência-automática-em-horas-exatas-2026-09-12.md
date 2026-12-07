# Antecedência automática em horas exatas

## Objetivo
Alterar os perfis automáticos para calcular cada disparo a partir do horário real do atendimento, usando antecedência em horas: 24, 48, 72, 240 ou outro valor configurado.

## Alterações
- Substituir a regra baseada em “dia + horário fixo” por `horário do atendimento − antecedência em horas`.
- Converter os perfis existentes de dias para horas (`dias_antes × 24`) para preservar suas regras atuais.
- Atualizar o cadastro e a edição do perfil para informar a antecedência em horas, exibindo também o equivalente em dias quando aplicável.
- Remover o horário fixo de disparo da tela, pois o horário passará a ser herdado do atendimento.
- Atualizar a “Lista do Dia” para mostrar somente os atendimentos cujo horário calculado de envio pertence ao dia atual, incluindo o horário previsto de cada mensagem.
- Manter a prevenção de duplicidade pelo histórico de sucesso de cada perfil e atendimento.

## Execução automática
- A rotina buscará apenas mensagens já vencidas para envio e ainda não enviadas, comparando o instante atual com o horário calculado.
- O agendador será ajustado para executar a cada minuto. Isso equivale a 1.440 verificações por dia e pode aumentar o custo por manter o banco mais ativo; em troca, o atraso máximo esperado fica próximo de 1 minuto. A alternativa mais econômica é manter cinco minutos, com atraso máximo aproximado de 5 minutos.

## Validação
- Cobrir com testes os exemplos de 24, 48, 72 e 240 horas.
- Confirmar que horário de Brasília e mudanças de data continuam corretos.
- Verificar criação, edição, lista diária e execução automática no aplicativo.
