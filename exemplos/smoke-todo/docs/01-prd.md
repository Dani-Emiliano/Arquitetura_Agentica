# PRD: smoke-todo (lista de tarefas)

## 1. Visão geral

**Problema e resultado.** Pessoas que organizam tarefas pessoais do dia a dia perdem compromissos por não ter um lugar simples e privado para anotá-las. Saberemos que o problema foi resolvido quando um usuário consegue, sozinho, criar uma conta, registrar tarefas, marcá-las como concluídas e removê-las, vendo apenas as próprias tarefas.

**Contexto.** Este produto é um teste de fumaça do plugin app-squad. O MVP é propositalmente pequeno (5 histórias).

**Métrica de sucesso (MVP).** Todos os critérios de aceite `CA-xx` aprovados no relatório de testes.

## 2. Personas

- **P1, Pessoa com tarefas pessoais**: adulta, usa o app sozinha, no navegador, sem colaboração com outras pessoas. Quer anotar e riscar tarefas rapidamente. Precisa de conta para que suas tarefas fiquem privadas e disponíveis em qualquer dispositivo.

## 3. Escopo

**Dentro do MVP**
- Cadastro, entrada (login) e saída (logout) com e-mail e senha.
- Criar tarefa com título.
- Listar as próprias tarefas, com estados vazio, carregando e erro.
- Marcar tarefa como concluída e reabri-la.
- Excluir tarefa.

**Fora do MVP**
- Editar o título de uma tarefa já criada.
- Recuperação de senha, confirmação de e-mail, login social.
- Compartilhamento ou colaboração entre usuários.
- Prazos, lembretes, prioridades, etiquetas, listas múltiplas, subtarefas.
- Busca, filtros e ordenação personalizada.
- Aplicativo móvel nativo, modo offline.
- Testes de ponta a ponta com navegador.

**Futuro**
- Edição de título, prazos e lembretes, etiquetas, filtros (pendentes/concluídas), recuperação de senha, compartilhamento de listas.

## 4. Histórias de usuário

| ID | História | Prioridade |
|----|----------|------------|
| US-01 | Como P1, quero me cadastrar e entrar com e-mail e senha, para que minhas tarefas fiquem privadas e associadas a mim. | Must |
| US-02 | Como P1, quero criar uma tarefa informando um título, para registrar o que preciso fazer. | Must |
| US-03 | Como P1, quero ver a lista das minhas tarefas, para saber o que está pendente e o que já fiz. | Must |
| US-04 | Como P1, quero marcar uma tarefa como concluída (e reabri-la), para acompanhar meu progresso. | Must |
| US-05 | Como P1, quero excluir uma tarefa, para tirar da lista o que não importa mais. | Should |

## 5. Regras de negócio

- **RN-01**: O título da tarefa é obrigatório, tem de 1 a 120 caracteres depois de remover espaços no início e no fim (trim). Título só com espaços é inválido. O valor salvo é o título já sem esses espaços.
- **RN-02**: Toda tarefa pertence a exatamente um usuário, o autenticado que a criou. Esse vínculo não pode ser alterado.
- **RN-03**: Um usuário só lê, altera e exclui as próprias tarefas. Tentativa de acesso a tarefa de outro usuário não retorna nem altera dados. Usuário não autenticado não acessa nenhuma tarefa.
- **RN-04**: Toda tarefa nova nasce com estado "pendente". Os estados possíveis são apenas "pendente" e "concluída".
- **RN-05**: Marcar como concluída registra a data e hora da conclusão; reabrir limpa esse registro e volta o estado a "pendente". Repetir a mesma operação (concluir tarefa já concluída) não gera erro e mantém o estado.
- **RN-06**: A lista é ordenada da tarefa criada mais recentemente para a mais antiga, misturando pendentes e concluídas.
- **RN-07**: Cada usuário pode ter no máximo 200 tarefas. Ao tentar criar a 201ª, a criação é recusada com mensagem informando o limite.
- **RN-08**: A senha tem no mínimo 8 caracteres. O e-mail deve ter formato válido e é único por conta (sem diferenciar maiúsculas de minúsculas).
- **RN-09**: A exclusão é definitiva, sem lixeira nem desfazer. A interface pede confirmação antes de excluir.
- **RN-10**: Toda validação (RN-01, RN-07, RN-08) é aplicada no servidor, independentemente de validação na interface.

## 6. Critérios de aceite

**US-01 Cadastro e entrada**
- **CA-01** (feliz): Dado um e-mail válido e não cadastrado e uma senha de 8 ou mais caracteres, quando a pessoa se cadastra, então a conta é criada e a pessoa fica autenticada.
- **CA-02** (erro): Dada uma senha com 7 caracteres, quando a pessoa tenta se cadastrar, então o cadastro é recusado com mensagem de senha curta e nenhuma conta é criada.
- **CA-03** (erro): Dado um e-mail com formato inválido (por exemplo "ana@"), quando a pessoa tenta se cadastrar, então o cadastro é recusado com mensagem de e-mail inválido.
- **CA-04** (erro): Dada uma conta existente, quando a pessoa informa a senha errada ao entrar, então a entrada é recusada com mensagem de credenciais inválidas e nenhuma sessão é criada.
- **CA-05** (feliz): Dada uma pessoa autenticada, quando ela escolhe sair, então a sessão é encerrada e o acesso às tarefas deixa de ser possível.
- **CA-06** (erro): Dado que já existe conta com "Ana@Exemplo.com", quando alguém tenta cadastrar "ana@exemplo.com", então o cadastro é recusado por e-mail já em uso.

**US-02 Criar tarefa**
- **CA-07** (feliz): Dada uma pessoa autenticada, quando ela cria uma tarefa com título "  Comprar pão  ", então a tarefa é salva com título "Comprar pão", estado pendente, vinculada a essa pessoa.
- **CA-08** (erro): Dada uma pessoa autenticada, quando ela tenta criar tarefa com título vazio ou só com espaços, então a criação é recusada com mensagem de título obrigatório e nenhuma tarefa é salva.
- **CA-09** (limite): Dado um título de exatamente 120 caracteres, quando a tarefa é criada, então ela é salva; com 121 caracteres, a criação é recusada com mensagem de limite de tamanho.
- **CA-10** (erro): Dada uma pessoa que já tem 200 tarefas, quando ela tenta criar mais uma, então a criação é recusada com mensagem do limite e a quantidade continua 200.

**US-03 Listar tarefas**
- **CA-11** (feliz): Dada uma pessoa com 3 tarefas criadas em momentos distintos, quando ela abre a lista, então vê as 3, da mais recente para a mais antiga, cada uma com título e estado.
- **CA-12** (vazio): Dada uma pessoa sem tarefas, quando abre a lista, então vê um estado vazio com mensagem orientando a criar a primeira tarefa.
- **CA-13** (isolamento): Dadas as pessoas A (com 2 tarefas) e B (com 1 tarefa), quando A lista as tarefas, então recebe somente as 2 dela; B recebe somente a dela.
- **CA-14** (erro): Dado que a busca das tarefas falha, quando a lista é carregada, então a interface mostra mensagem de erro com opção de tentar novamente, sem exibir lista parcial. *(Regra de apresentação do estado de erro e carregando: se não houver teste de integração viável, marcar NÃO VERIFICADO.)*
- **CA-15** (erro): Dado um acesso sem autenticação, quando se tenta ler tarefas, então nenhuma tarefa é retornada.

**US-04 Concluir e reabrir**
- **CA-16** (feliz): Dada uma tarefa pendente da pessoa, quando ela a marca como concluída, então o estado passa a concluída e a data e hora de conclusão ficam registradas.
- **CA-17** (feliz): Dada uma tarefa concluída, quando a pessoa a reabre, então o estado volta a pendente e a data e hora de conclusão ficam vazias.
- **CA-18** (idempotência): Dada uma tarefa já concluída, quando se solicita concluí-la de novo, então não há erro e o estado continua concluída.
- **CA-19** (erro): Dada uma tarefa da pessoa A, quando a pessoa B tenta concluí-la, então nada é alterado e a tarefa de A continua com o estado anterior.

**US-05 Excluir tarefa**
- **CA-20** (feliz): Dada uma tarefa da pessoa, quando ela confirma a exclusão, então a tarefa deixa de existir e não aparece mais na lista.
- **CA-21** (erro): Dada uma tarefa da pessoa A, quando a pessoa B tenta excluí-la, então nada é excluído e a tarefa continua na lista de A.
- **CA-22** (cancelamento): Dado o pedido de exclusão, quando a pessoa cancela na confirmação, então a tarefa é mantida. *(Depende de interação de interface; sem teste de navegador, cobrir a lógica de confirmação por teste de unidade do componente/função ou marcar NÃO VERIFICADO.)*

## 7. Requisitos não funcionais

- **Segurança e privacidade**: isolamento de dados por usuário garantido na camada de dados (não só na interface), conforme RN-03; senhas nunca armazenadas ou exibidas em texto puro; segredos fora do código versionado.
- **Desempenho**: a lista de até 200 tarefas carrega em até 2 segundos em condições normais de rede (meta; não medida no teste de fumaça).
- **Acessibilidade**: todos os campos e botões têm rótulo textual e são operáveis por teclado; estado de tarefa não depende só de cor.
- **Idioma**: interface e mensagens em português do Brasil.

## 8. Premissas e pendências

**Premissas** (assumidas, não confirmadas pelo dono do produto)
- **PR-01**: Uso individual; não há compartilhamento de tarefas.
- **PR-02**: Só e-mail e senha, sem confirmação de e-mail, para manter o MVP pequeno.
- **PR-03**: Limite de 200 tarefas por usuário e título de 120 caracteres são valores escolhidos por este PRD.
- **PR-04**: A tarefa tem apenas título e estado; sem descrição, prazo ou prioridade.
- **PR-05**: Excluir é definitivo; edição de título fica fora do MVP.
- **PR-06**: Sem testes de navegador neste teste de fumaça: critérios de interface (CA-14, CA-22) são cobertos por teste de unidade/integração ou ficam NÃO VERIFICADO.
- **PR-07**: A mensagem exata de cada erro será definida pela UX; os critérios exigem apenas que a mensagem indique o motivo descrito.

**Pendências**
- O template `template-prd.md` e o guia de critérios não puderam ser lidos (permissão negada); o PRD segue as 8 seções obrigatórias do método.
- Perguntas ao dono do produto: (1) confirma o limite de 200 tarefas e 120 caracteres? (2) edição de título deve entrar no MVP?

**Histórico de revisões**
- v1: versão inicial.
