# Filtro por convênio e totalizador de agendamentos

## Objetivo

Adicionar à tela de Agendamentos um filtro por convênio e mostrar quantos agendamentos correspondem ao período e aos demais filtros selecionados.

## Alterações

- Incluir um seletor de convênio junto aos filtros existentes, com opção para todos os convênios.
- Aplicar o convênio selecionado diretamente à consulta de agendamentos.
- Exibir um totalizador claro acima da tabela, atualizado conforme paciente, data/período, status e convênio.
- Manter o botão **Limpar** restaurando todos os filtros, incluindo convênio.
- Preservar o comportamento mobile-first da tela.

## Detalhes técnicos

- Usar a lista de convênios já carregada pela tela.
- Incluir o convênio na chave da consulta para atualizar a listagem e o total automaticamente.
- O total será calculado sobre todos os resultados filtrados retornados, não apenas sobre linhas visíveis.
- Validar compilação e conferir o fluxo no navegador em desktop e celular.