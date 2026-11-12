// Microcopy de docs/02-ux.md, seção 6. Os textos devem ficar idênticos aos do documento.
export const messages = {
  "app.nome": "smoke-todo",
  "auth.entrar.titulo": "Entrar",
  "auth.entrar.botao": "Entrar",
  "auth.entrar.carregando": "Entrando...",
  "auth.entrar.link_cadastro": "Não tem conta? Criar conta",
  "auth.cadastro.titulo": "Criar conta",
  "auth.cadastro.botao": "Criar conta",
  "auth.cadastro.carregando": "Criando conta...",
  "auth.cadastro.link_entrar": "Já tem conta? Entrar",
  "auth.campo.email": "E-mail",
  "auth.campo.senha": "Senha",
  "auth.dica.senha": "Use pelo menos 8 caracteres.",
  "auth.erro.email_invalido":
    "E-mail inválido. Confira se digitou algo como nome@exemplo.com.",
  "auth.erro.senha_curta": "Senha curta demais. Use pelo menos 8 caracteres.",
  "auth.erro.email_em_uso":
    "Este e-mail já está em uso. Tente entrar ou use outro e-mail.",
  "auth.erro.credenciais":
    "Credenciais inválidas. Confira seu e-mail e sua senha.",
  "auth.sair": "Sair",
  "auth.sair.carregando": "Saindo...",
  "tarefas.titulo": "Minhas tarefas",
  "tarefa.campo": "Nova tarefa",
  "tarefa.botao_criar": "Adicionar tarefa",
  "tarefa.criando": "Adicionando...",
  "tarefa.erro.titulo_obrigatorio":
    "Título obrigatório. Informe o título da tarefa.",
  "tarefa.erro.titulo_longo":
    "Título longo demais. O limite é de 120 caracteres.",
  "tarefa.erro.limite":
    "Limite de 200 tarefas atingido. Exclua alguma tarefa para criar outra.",
  "tarefa.erro.criar": "Não foi possível adicionar a tarefa. Tente novamente.",
  "tarefa.criada": "Tarefa adicionada.",
  "tarefa.concluida": "Tarefa concluída.",
  "tarefa.reaberta": "Tarefa reaberta.",
  "tarefa.excluida": "Tarefa excluída.",
  "tarefa.selo_concluida": "Concluída",
  "tarefa.excluir": "Excluir",
  "tarefa.erro.atualizar":
    "Não foi possível atualizar a tarefa. Tente novamente.",
  "tarefa.erro.excluir": "Não foi possível excluir a tarefa. Ela foi mantida.",
  "lista.carregando": "Carregando suas tarefas...",
  "lista.vazio.titulo": "Você ainda não tem tarefas",
  "lista.vazio.texto":
    'Digite um título no campo acima e escolha "Adicionar tarefa" para criar a primeira.',
  "lista.erro": "Não foi possível carregar suas tarefas.",
  "lista.tentar_novamente": "Tentar novamente",
  "excluir.titulo": "Excluir tarefa?",
  "excluir.cancelar": "Cancelar",
  "excluir.confirmar": "Excluir tarefa",
  "excluir.carregando": "Excluindo...",
  "erro.generico": "Algo deu errado. Tente novamente em instantes.",
} as const;

export type MessageKey = keyof typeof messages;

/** `lista.contador`: "{n} tarefa" / "{n} tarefas". */
export function formatTaskCounter(count: number): string {
  return count === 1 ? "1 tarefa" : `${count} tarefas`;
}

/** `excluir.texto`. */
export function formatDeleteText(title: string): string {
  return `"${title}" será excluída para sempre. Não dá para desfazer.`;
}

/** Nome acessível do botão Excluir de cada tarefa (docs/02-ux.md, seção 5). */
export function formatDeleteLabel(title: string): string {
  return `Excluir tarefa ${title}`;
}
