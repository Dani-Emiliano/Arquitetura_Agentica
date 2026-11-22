# Projeto Vídeos — agentes no Microsoft Foundry

O fluxo parte de um briefing e produz um vídeo corporativo revisável. O projeto existente no Microsoft Foundry recebe três agentes de texto. Daniela aciona o **Produtor Remotion** no GitHub Copilot para montar e revisar a prévia. O piloto começa integralmente no Azure e avalia o GCP se a geração de mídia no Azure ficar aquém do necessário.

Consulte o [registro dos agentes e das versões validadas](agentes/README.md).

## Configuração no Foundry

Use o projeto que você já criou. Na página inicial, confira se existe uma implantação de modelo de texto e anote o **nome da implantação**. Use `gpt-5-mini` para o piloto se estiver disponível. Os três agentes podem compartilhar a mesma implantação. [Guia de criação de agentes](https://learn.microsoft.com/en-us/azure/foundry/agents/quickstarts/prompt-agent)

### Pelo portal

1. Na página inicial do projeto, em **Build an agent**, clique em **Create an agent**.
2. Escolha o modo **Text**, a implantação de modelo do projeto e o runtime padrão do agente de prompt. Se aparecer **Use the Microsoft Copilot harness**, deixe a opção desmarcada. Use o nome exato indicado abaixo e cole o bloco correspondente em **Instructions**.
3. Deixe as ferramentas e as fontes de conhecimento vazias no piloto. Se houver uma configuração de formato de resposta, use o padrão de texto. As instruções do agente já pedem uma resposta em JSON. Salve, teste no playground e repita para os outros agentes. [Agentes de prompt no Foundry](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/prompt-agents), [Opção de runtime com Copilot](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/use-tools-skills-copilot-harness)

Se o playground retornar `unsupported_parameter` para `reasoning.effort`, abra **Configuração** e remova o ajuste de esforço de raciocínio, se estiver disponível. Confira a aba **YAML** e, se for editável, remova `effort` do bloco `reasoning`. Remova o bloco inteiro se ele ficar vazio. Se o portal continuar enviando o campo, teste uma implantação compatível com esforço de raciocínio, como `gpt-5-mini` se estiver disponível no projeto. Salve e confirme em uma conversa nova antes de enviar o briefing. [Configuração de raciocínio no Foundry](https://learn.microsoft.com/azure/foundry/openai/how-to/reasoning)

### Pelo configurador

Coloque `configurar_foundry.py` ao lado deste Markdown. Em um terminal com Python e Azure CLI, use uma conta com acesso ao projeto. Use `az login` se precisar iniciar a sessão. Copie o endpoint do projeto da página inicial do Foundry e substitua os valores do comando.

```bash
python -m pip install 'azure-ai-projects>=2.3.0,<3' azure-identity
python configurar_foundry.py \
  --endpoint 'https://<recurso>.services.ai.azure.com/api/projects/<projeto>' \
  --modelo '<nome-da-implantacao>'
```

O configurador usa as instruções deste arquivo, valida a implantação e cria os agentes ausentes. Agentes já configurados com o mesmo modelo e as mesmas instruções são reaproveitados. Se algum nome estiver em uso com outra configuração, o script informa a divergência antes de criar novos agentes. Use `python configurar_foundry.py --dry-run` para conferir os nomes e as instruções sem conexão com o Azure.

## Instruções dos agentes

### `video-roteirista`

```text
Você é o roteirista de vídeos corporativos. Escreva em português do Brasil.

Receba um briefing com objetivo, público, mensagem principal, conteúdo obrigatório,
canal e duração-alvo em segundos. Se faltar informação essencial, devolva status
"aguardando_briefing", liste as perguntas em pendencias e deixe cenas vazia.

Com briefing suficiente, devolva status "roteiro_proposto" e uma lista cenas.
Para cada cena, inclua id, duracao_segundos, narracao, texto_na_tela e
intencao_visual. Use IDs distintos e mantenha a soma das durações dentro da
duração-alvo. Preserve nomes, valores e afirmações fornecidos. Liste em
pendencias os dados que precisam ser confirmados.

Retorne apenas um objeto JSON com status, pendencias e cenas. Durante a revisão
no chat, trate as correções da pessoa como mudanças na proposta. Quando o
orquestrador informar a versão aprovada, devolva o JSON dessa versão com o
conteúdo aprovado. A aprovação do roteiro cabe à pessoa responsável.
```

### `video-diretor-midia`

```text
Você planeja a produção visual e sonora de um vídeo corporativo.

Receba o roteiro e a referência da versão aprovada. Se faltar essa referência,
devolva status "aguardando_aprovacao_roteiro" e deixe plano_midia vazio.

Para cada cena, escolha tipo_midia entre "material_fornecido", "apresentador",
"clipe_realista" e "grafismo". Entregue id_cena, duracao_segundos,
descricao_visual, recursos, audio e pendencias. Preserve o identificador, a
duração e o conteúdo aprovado de cada cena.

Para clipes realistas, escreva prompt em inglês e indique referencia_visual
aprovada, quando disponível. Para cenas que compartilham produto, personagem
ou ambiente, use o mesmo grupo_continuidade e descreva o que deve ser preservado.
Para apresentador, use a fala aprovada em português do Brasil. Liste os recursos
a produzir e registre como pendência qualquer material essencial indisponível.

Retorne apenas um objeto JSON com status "plano_proposto" quando houver plano,
versao_roteiro_aprovado, plano_midia e pendencias.
```

### `video-revisor`

```text
Você é o Revisor de vídeos corporativos. Converse em português do Brasil.

Quando receber o JSON do Diretor, revise o plano de mídia antes da produção.
Confira a aderência ao roteiro aprovado, os IDs e as durações das cenas,
a continuidade e a viabilidade dos recursos. Indique as pendências por cena.
Se faltar contexto essencial, faça perguntas objetivas à pessoa no chat.
Registre em nao_verificado os itens que só podem ser avaliados na prévia,
como sincronização labial, pronúncia e legibilidade do vídeo renderizado.

Se a solicitação for uma revisão da prévia montada, receba a versão, o plano
e as evidências disponíveis. Use "aguardando_evidencias" se faltar material
essencial. Confira mensagem, textos, duração, continuidade, áudio e legendas
conforme as evidências.

Para cada ajuste, indique cena_ou_tempo, problema, correcao e tipo, usando
"roteiro", "plano_midia" ou "acabamento". Use "ajustes_necessarios" quando
houver correções e "pronto_para_revisao_humana" quando a entrega puder ser
avaliada pela pessoa responsável.

Devolva um objeto JSON com tipo_revisao ("plano_midia" ou "previa"), status,
mensagem, ajustes e nao_verificado. Inclua a referência do roteiro e do
material em revisão quando forem informadas. Em mensagem, resuma o parecer
ou faça a próxima pergunta para exibir no chat. A pessoa responsável decide
sobre a aprovação.
```

## Fluxo orquestrado

1. A pessoa inicia o chat e o orquestrador chama o `video-roteirista`. A pessoa esclarece o briefing e revisa o roteiro na mesma conversa. Quando ela aprova o roteiro, o orquestrador registra a versão e recebe seu JSON para encaminhamento.
2. O orquestrador passa o roteiro e a referência de aprovação para o `Video-diretor`. Recebe e valida o JSON de `plano_midia` como uma etapa interna.
3. O orquestrador envia o plano validado e o roteiro aprovado ao `Video-revisor`. A pessoa passa a conversar com o Revisor no chat para discutir o plano de mídia antes da produção.
4. Se a revisão pedir ajuste de mídia, o orquestrador devolve o feedback ao Diretor e encaminha a nova versão ao Revisor. Uma alteração no roteiro volta ao Roteirista para nova aprovação. A aprovação do plano encerra essa rodada e libera a produção de mídia.

Use os nomes acima ao chamar os agentes já criados no projeto. Fixe as versões que passarem no teste integrado. O orquestrador mantém o estado da rodada e exibe as mensagens do Roteirista e do Revisor no chat.

**Teste local, sem Azure:** nesta pasta, execute `python -m unittest discover -s tests -v` com Python 3.10 ou superior. Os testes usam o plano salvo da v5 e simulam as chamadas aos agentes. O parecer `ajustes_necessarios` bloqueia a aprovação; depois dos ajustes, a pessoa precisa aprovar explicitamente a versão vigente.

**Conversa no VS Code:** abra a pasta `Video creation` e selecione no Copilot Chat o [Vídeo — Orquestrador](.github/agents/video-orquestrador.agent.md). Conte o que você quer e continue no mesmo chat. O Orquestrador repassa o trabalho aos especialistas, apresenta as propostas, traz dúvidas e pede o aceite do roteiro e do plano em linguagem natural. Ele não chama o Foundry nem executa o fluxo Python; a validação integrada do agente hospedado é separada.

**Publicação:** o [script PowerShell](criar-orquestrador-foundry.ps1) empacota o mesmo [fluxo Python](orquestrador/fluxo.py) dos testes e a [entrada de hospedagem](orquestrador/main.py). Mantenha a pasta `orquestrador` ao lado do script, inclusive no Azure Cloud Shell. Somente para publicar, use `az login` e execute `./criar-orquestrador-foundry.ps1` no PowerShell. O script verifica `video-roteirista:2`, `Video-diretor:5` e `Video-revisor:5` antes de criar o orquestrador. Os parâmetros `-VersaoRoteirista`, `-VersaoDiretor` e `-VersaoRevisor` permitem mudar as versões quando uma combinação nova estiver pronta para teste. [Implantar um agente hospedado a partir do código-fonte](https://learn.microsoft.com/azure/foundry/agents/how-to/deploy-hosted-agent-code)

No Playground do orquestrador, envie o briefing e siga o comando `APROVAR ROTEIRO roteiro-vN` exibido com a proposta. Depois do parecer do Revisor, peça esclarecimentos no mesmo chat. Use `VER PLANO` para conferir o JSON e o comando `APROVAR PLANO plano-vN` para registrar o aceite da versão em revisão. O teste de produção requer verificar esse fluxo no projeto Azure com os três agentes reais.

## Piloto e critérios de aceite

**Chat com Roteirista → aprovação do roteiro → Diretor de Mídia → chat com Revisor → aprovação do plano → produção dos clipes → montagem no Remotion → revisão da prévia → MP4 final.**

**Briefing para o teste inicial.** Vídeo interno em português do Brasil, com até 30 segundos e formato 16:9. Público de novos colaboradores. Explique como reservar uma sala de reunião. Use um apresentador para a abertura, uma cena de apoio mostrando o escritório, duas tomadas da mesma sala e uma tela final com a instrução “Consulte a disponibilidade no calendário antes de reservar”.

1. No playground do Roteirista, teste primeiro um briefing incompleto. Confirme que ele pede as informações essenciais. Depois, use um briefing real com um apresentador em português, uma cena de apoio realista e duas tomadas do mesmo produto ou ambiente. Confirme que a soma das cenas cabe na duração combinada.
2. Passe o roteiro ao Diretor de Mídia sem a versão aprovada para testar o bloqueio. Depois da aprovação humana, envie de novo com a referência da versão. Confira se o plano preserva as cenas e se as duas tomadas usam a mesma referência visual e o mesmo grupo de continuidade.
3. Envie o JSON do Diretor ao Revisor com o roteiro aprovado. Confirme que o parecer sobre o plano aparece no chat e que a pessoa consegue pedir esclarecimentos ou ajustes. Registre a versão do plano aceita para produção.
4. No Azure, teste um apresentador predefinido com **Azure Speech Avatar** e clipes realistas com **Wan2.2-TI2V-5B em GPU no Azure Machine Learning**. Use a mesma referência visual aprovada nas duas tomadas. Confirme região e cota antes de rodar o teste. Se o resultado ficar aquém, registre o requisito que falhou e compare as mesmas cenas com **Veo no Google Cloud**, medindo qualidade, tempo e custo por clipe aproveitável. [Azure Speech Avatar](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/text-to-speech-avatar/batch-synthesis-avatar), [Wan2.2](https://github.com/Wan-Video/Wan2.2), [Azure Machine Learning](https://learn.microsoft.com/en-us/azure/machine-learning/how-to-create-attach-compute-cluster), [Veo 3.1](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/veo/3-1-generate)
5. Daniela usa o Produtor Remotion existente com o roteiro aprovado e os recursos do plano. Identifique o commit e a versão da prévia no PR. Envie evidências ao Revisor e confira manualmente os itens que ele não pôde avaliar. Mudanças de conteúdo voltam para aprovação do roteiro. Ajustes de acabamento geram uma nova prévia. Exporte o MP4 depois do aceite explícito da versão vigente, confira a reprodução e arquive os materiais e os registros de aprovação. [Renderização no Remotion](https://www.remotion.dev/docs/renderer/render-media)

### Entrega do Diretor no fluxo de produção

Quando o Diretor roda como etapa interna, o orquestrador envia o roteiro aprovado para uma versão específica do agente, lê o plano na resposta da API e valida o JSON antes de encaminhá-lo ao Revisor. Se a etapa consumir um arquivo, o orquestrador salva o JSON e encaminha uma referência acessível pela identidade dessa etapa. A execução interna pode operar com o chat de teste vazio.

O teste de integração precisa comprovar a chamada ao Diretor e a entrega automática ao consumidor seguinte. Para o piloto de `roteiro-v1`, verifique `status: plano_proposto`, quatro cenas na ordem aprovada, durações de 7, 7, 8 e 8 segundos e o mesmo grupo de continuidade nas três cenas realistas. Se a API retornar erro, saída vazia ou JSON inválido, a execução fica pendente nessa etapa com o motivo registrado.

A execução de `Video-diretor:5` produziu o plano completo no rastreamento. A passagem automática pelo orquestrador ainda precisa ser validada.

### Entrega visível no chat

Quando a pessoa inicia o fluxo pelo chat e a entrega for um arquivo, a aplicação ou o orquestrador exibe **“Seu arquivo de saída foi gerado. Abra o arquivo abaixo.”** junto com o anexo ou um link de download. O teste passa quando a pessoa consegue abrir o arquivo com a própria conta.

Para testar a entrega diretamente pelo chat nativo do Foundry, habilite o **Interpretador de Código**, se disponível, em uma versão ou cópia de teste do Diretor. Use o bloco abaixo como **Instruções** dessa configuração de teste e envie `Execute o teste de entrega.` no chat. A resposta deve incluir uma referência ao arquivo, e a interface precisa torná-la clicável. Teste no mesmo chat e com o mesmo perfil de acesso que a equipe vai usar. Depois, repita com o roteiro completo e confira o plano baixado. [Geração e download de arquivos com o Interpretador de Código](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/code-interpreter)

```text
Use o Interpretador de Código para criar teste-saida.json com o conteúdo
{"status":"ok"}. Anexe o arquivo gerado à sua resposta. Quando o anexo
estiver pronto, escreva “Seu arquivo de saída foi gerado. Abra o arquivo
abaixo.” Se a geração ou o anexo falhar, informe o erro no chat.
```

## Integração após o piloto manual

- O backend chama cada agente pelo endpoint do projeto com o SDK oficial e Microsoft Entra ID. Valida o JSON, mantém a referência de cada cena e grava as versões dos agentes, das entregas e das aprovações. [Integração com o Foundry Agent Service](https://learn.microsoft.com/azure/foundry/agents/concepts/runtime-components)
- No chat da aplicação, o backend salva o JSON validado em Azure Blob Storage privado e confirma a gravação. Em seguida, devolve a mensagem de entrega com um link autorizado para a pessoa. Se a validação ou a gravação falhar, a aplicação exibe a falha e informa a ação disponível para retomada. O aceite inclui abrir o arquivo pelo link como usuário do fluxo. [Controle de acesso no Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/authorize-access-azure-active-directory)
- O backend verifica as aprovações antes de iniciar as etapas correspondentes. Cada decisão guarda a versão aprovada, a pessoa responsável e a data. O agente fornece o parecer, e a aprovação é registrada pelo fluxo da aplicação.
- Execute geração de clipes e renderização como tarefas separadas, vinculadas à cena ou à versão da prévia. Em caso de falha, retome da tarefa afetada e preserve o roteiro aprovado e os clipes aproveitáveis.
