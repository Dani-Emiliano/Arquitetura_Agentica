# Projeto de vídeos

Fluxo do piloto: **briefing → roteiro → aprovação humana → plano de mídia → parecer → aprovação humana do plano → teste de produção → revisão da prévia**.

## O que foi implementado

- **Copilot Chat:** o [Vídeo — Orquestrador](./.github/agents/video-orquestrador.agent.md) é o ponto de contato. Ele delega ao [Roteirista](./.github/agents/video-roteirista.agent.md), ao [Diretor de Mídia](./.github/agents/video-diretor.agent.md), ao [Revisor](./.github/agents/video-revisor.agent.md) e, para testes autorizados, ao [Animador 3D](./.github/agents/video-animador-3d.agent.md). O Animador pode chamar o Foundry quando houver autorização explícita.
- **Orquestrador:** o [fluxo em Python](./orquestrador/fluxo.py) controla as chamadas, valida o plano e exige aprovação humana da versão vigente. O [publicador PowerShell](./criar-orquestrador-foundry.ps1) empacota o mesmo código usado nos testes.
- **Testes locais:** os [testes automatizados](./tests/test_fluxo.py) simulam as chamadas aos agentes e usam a saída salva do Diretor v5. Eles verificam a entrega ao Revisor, o bloqueio por ajustes ou dados pendentes e a aprovação da versão corrigida.

## Como começar

Após o aceite do plano, o Orquestrador pode propor um teste curto e, mediante autorização explícita, chamar o [Animador 3D](./.github/agents/video-animador-3d.agent.md). A coordenação dessa etapa roda no VS Code; a alternativa de geração de imagens chama o Foundry.

Como alternativa para cenas compatíveis, o Animador pode usar o [agente de imagem e o FLUX.2-pro no Foundry](./foundry-fluxos.ps1), após autorização para o envio das informações necessárias e os custos. As imagens são animadas no [Blender](./blender-imagens/blender-video-de-imagens.ps1) com parallax aproximado em 2,5D: isso não cria movimentos reais dos personagens ou objetos. Textos aprovados são inseridos na montagem, não na imagem gerada. O roteiro e o plano continuam definindo duração, proporção e áudio; faltas ou diferenças devem ser informadas antes da revisão humana.

O fluxo de imagem usa a configuração local `agentes-foundry.json`, produzida pelo [script de configuração do Foundry](./setup-foundry-agentes.ps1). Confira os recursos e custos antes de executá-lo; esse arquivo local contém identificadores do ambiente e não acompanha o repositório.

O montador de imagens atual usa duração igual por imagem e saída 1280 × 720; planos com outras durações ou proporções exigem adaptação. O [script de áudio](./producao/adicionar-audio.ps1) aceita uma única faixa: informe `-Audio` com uma mixagem adequada e autorizada. Sem esse parâmetro ele gera uma trilha-guia, que não substitui o áudio aprovado. O fluxo entre esses componentes é conduzido pelo Animador no VS Code; não há execução automática de ponta a ponta no orquestrador hospedado.

Para a futura integração com um site, o orquestrador hospedado do projeto `geracao-de-video` foi testado no endpoint próprio de agentes, `/agents/Video-orquestrador/endpoint/protocols/openai/responses`, com `api-version=v1` e `store: true`. A chamada ao endpoint geral de respostas retorna HTTP 400 para esse agente hospedado; com `store: false`, o endpoint próprio retornou erro de armazenamento. O teste confirmou apenas uma resposta inicial, não a persistência entre mensagens nem o fluxo completo. O uso de `store: true` exige considerar retenção e privacidade dos dados antes da publicação. As instruções de produção deste repositório não foram implantadas no orquestrador hospedado; a Azure Function e o site privado ainda não estão implementados.

O [renderizador](./producao/renderizar-blender.ps1) usa Blender 5.x para transformar um `.blend` com câmera ativa em MP4:

```powershell
.\producao\renderizar-blender.ps1 -Cena '.\producao\teste.blend' -Saida '.\producao\previa.mp4'
```

O comando procura o Blender no `PATH` ou na pasta padrão da edição portátil 5.3.0 usada no piloto. Para outra instalação, informe o caminho para `blender.exe` com `-Blender`. O destino não pode existir; o render preserva a resolução, o FPS e o intervalo de quadros da cena.

Não é preciso preparar uma biblioteca de personagens. O Animador reaproveita recursos aprovados, cria o que puder no Blender e busca apenas o que faltar em fontes autorizadas, com licença registrada. Recursos finais que não afetem o objetivo do teste podem ficar para depois. O Orquestrador traz só as decisões necessárias e distingue preparação, execução e MP4 entregue.

### Render no Azure Batch

O [pool Linux](./producao/azure/pool.json) provisiona os nós com Blender 5.3.0 e fica com **zero nós** fora das janelas de teste. Em uma janela autorizada, a operação do Azure escala o pool `blender-cpu` de zero a um nó no portal e volta a zero quando os jobs terminarem. A conta `vrovideorender` e os contêineres privados `cenas` e `previas` ficam em Brazil South. O nó lê a cena e envia o MP4 com identidade gerenciada, sem chaves. No piloto, a submissão parte do VS Code; o Foundry hospedado ainda não chama o Batch diretamente.

Com Azure CLI autenticado e permissões para criar jobs, enviar cenas e ler prévias:

```powershell
.\producao\azure\render-batch.ps1 -Cena '.\producao\teste.blend' -EscopoAutorizado
.\producao\azure\render-batch.ps1 -JobId '<ID retornado>'
.\producao\azure\render-batch.ps1 -JobId '<ID retornado>' -Saida '.\producao\previa.mp4'
```

Empacote os recursos no `.blend` antes de enviar. O arquivo precisa conter câmera e intervalo de quadros do teste autorizado. O MP4 é entregue para revisão humana; o Reel completo não é liberado automaticamente.

1. Abra a pasta `Video creation` no VS Code. No Copilot Chat, selecione **Vídeo — Orquestrador** e diga **“Quero criar um vídeo novo”**. Se já souber o tema ou outros detalhes, pode incluí-los. O Orquestrador conduz a descoberta e confirma o briefing antes de chamar o Roteirista. Continue no mesmo chat para pedir ajustes e aprovar propostas. Veja o exemplo no [guia HTML](./guia-fluxo-video.html).
2. No terminal dessa pasta, com Python 3.10 ou superior, rode:

   ```powershell
   python -m unittest discover -s tests -v
   ```

3. Só depois dos testes locais, siga a seção **Teste integrado no Foundry** do [guia HTML](./guia-fluxo-video.html#foundry). A publicação cria uma versão do agente hospedado; o teste integrado com os agentes reais ainda está pendente.

Para abrir o guia no navegador no Windows, execute `Invoke-Item .\guia-fluxo-video.html` no PowerShell. Veja também a [documentação do projeto](./projeto-videos.md) e o [registro das versões dos agentes](./agentes/README.md).
