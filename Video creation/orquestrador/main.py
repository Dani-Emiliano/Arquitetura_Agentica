import asyncio

from agent_framework import BaseAgent, AgentResponse, AgentResponseUpdate, Content, Message, ResponseStream
from agent_framework_foundry_hosting import ResponsesHostServer

from fluxo import FalhaDoAgente, conduzir


class Orquestrador(BaseAgent):
    def run(self, messages=None, *, stream=False, session=None, **kwargs):
        async def responder():
            if session is None:
                return "Abra uma conversa com histórico para acompanhar o roteiro e as aprovações."
            texto = messages if isinstance(messages, str) else ""
            if isinstance(messages, Message):
                texto = messages.text
            elif isinstance(messages, (list, tuple)):
                texto = next((m.text for m in reversed(messages) if m.role == "user"), "")
            if not texto or not texto.strip():
                return "Envie o briefing do vídeo ou sua pergunta sobre a etapa atual."
            estado = session.state.setdefault("video", {})
            try:
                return await asyncio.to_thread(conduzir, estado, texto.strip())
            except FalhaDoAgente as erro:
                acao = "Envie `TENTAR NOVAMENTE` para retomar." if estado.get("fase") == "diretor" else "Envie novamente a solicitação para retomar."
                return f"A etapa ficou pendente. {erro} {acao}"

        async def resposta_completa():
            return AgentResponse(messages=[Message(role="assistant", contents=[Content.from_text(await responder())])])

        async def resposta_incremental():
            yield AgentResponseUpdate(role="assistant", contents=[Content.from_text(await responder())])

        if stream:
            return ResponseStream(resposta_incremental(), finalizer=AgentResponse.from_updates)
        return resposta_completa()


if __name__ == "__main__":
    ResponsesHostServer(Orquestrador(name="Video-orquestrador"), history_source="agent").run()
