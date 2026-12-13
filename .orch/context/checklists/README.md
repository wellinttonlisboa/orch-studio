# Checklists do requisito

A skill checklist confere o `spec.md` contra estes arquivos antes do gate 1, como "testes unitários do texto": cada
item verifica se o requisito diz o que precisa dizer, não se o código faz. Um item que o spec não cobre vira uma
dúvida para o desenvolvedor; um item que não se aplica ao card fica marcado `n/a` com o motivo.

Cada arquivo é um domínio. O time edita, cria e apaga arquivos à vontade: o `orch init --update-files` nunca sobrescreve
esta pasta. Item novo começa com `- [ ]` e uma pergunta que o spec responde com sim ou não.
