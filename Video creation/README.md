# Projeto de vídeos

Fluxo do piloto: **briefing → roteiro → aprovação humana → plano de mídia → parecer → aprovação humana do plano → produção da prévia no Remotion**.

## O que foi implementado

- **Copilot Chat:** o [Vídeo — Orquestrador](./.github/agents/video-orquestrador.agent.md) é o ponto de contato. Ele delega ao [Roteirista](./.github/agents/video-roteirista.agent.md), ao [Diretor de Mídia](./.github/agents/video-diretor.agent.md) e ao [Revisor](./.github/agents/video-revisor.agent.md). Os especialistas trabalham nos bastidores; o Orquestrador traz as propostas, dúvidas e decisões em linguagem de negócio, sem chamar o Foundry.
- **Orquestrador:** o [fluxo em Python](./orquestrador/fluxo.py) controla as chamadas, valida o plano e exige aprovação humana da versão vigente. O [publicador PowerShell](./criar-orquestrador-foundry.ps1) empacota o mesmo código usado nos testes.
- **Testes locais:** os [testes automatizados](./tests/test_fluxo.py) simulam as chamadas aos agentes e usam a saída salva do Diretor v5. Eles verificam a entrega ao Revisor, o bloqueio por ajustes ou dados pendentes e a aprovação da versão corrigida.

## Como começar

1. Abra a pasta `Video creation` no VS Code. No Copilot Chat, selecione **Vídeo — Orquestrador** e diga **“Quero criar um vídeo novo”**. Se já souber o tema ou outros detalhes, pode incluí-los. O Orquestrador conduz a descoberta e confirma o briefing antes de chamar o Roteirista. Continue no mesmo chat para pedir ajustes e aprovar propostas. Veja o exemplo no [guia HTML](./guia-fluxo-video.html).
2. No terminal dessa pasta, com Python 3.10 ou superior, rode:

   ```powershell
   python -m unittest discover -s tests -v
   ```

3. Só depois dos testes locais, siga a seção **Teste integrado no Foundry** do [guia HTML](./guia-fluxo-video.html#foundry). A publicação cria uma versão do agente hospedado; o teste integrado com os agentes reais ainda está pendente.

Para abrir o guia no navegador no Windows, execute `Invoke-Item .\guia-fluxo-video.html` no PowerShell. Veja também a [documentação do projeto](./projeto-videos.md) e o [registro das versões dos agentes](./agentes/README.md).
