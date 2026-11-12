import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DeleteDialog } from "@/app/tarefas/DeleteDialog";
import { TaskList } from "@/app/tarefas/TaskList";
import { formatDeleteText, formatTaskCounter, messages } from "@/lib/messages";
import {
  boardReducer,
  deriveListView,
  initialBoardState,
  taskInDeleteDialog,
  type BoardState,
} from "@/lib/tasks/board-state";
import type { Task } from "@/lib/tasks/types";

/**
 * Apresentação sem navegador: os componentes reais de T3 renderizados para HTML
 * (`react-dom/server`) a partir do estado do reducer real. Cobre o que aparece na tela;
 * cliques, foco e o `<dialog>` modal aberto só se verificam em navegador (PR-06).
 */

const noop = () => {};

function task(overrides: Partial<Task> & Pick<Task, "id" | "title">): Task {
  return {
    status: "pending",
    completedAt: null,
    createdAt: "2026-11-12T09:00:00.000Z",
    ...overrides,
  };
}

const TASKS: Task[] = [
  task({ id: "00000000-0000-4000-8000-000000000003", title: "Comprar pão" }),
  task({
    id: "00000000-0000-4000-8000-000000000002",
    title: "Pagar conta",
    status: "completed",
    completedAt: "2026-11-12T10:00:00.000Z",
  }),
  task({ id: "00000000-0000-4000-8000-000000000001", title: "Ligar para o banco" }),
];

function renderList(state: BoardState): string {
  return renderToStaticMarkup(
    createElement(TaskList, {
      view: deriveListView(state),
      tasks: state.tasks,
      busyIds: state.busyIds,
      taskErrors: state.taskErrors,
      onRetry: noop,
      onToggle: noop,
      onDeleteRequest: noop,
    }),
  );
}

const loaded = boardReducer(initialBoardState, { type: "load_succeeded", tasks: TASKS });

describe("T3 lista de tarefas (HTML renderizado)", () => {
  it("CA-11: mostra as 3 tarefas na ordem recebida, cada uma com título e estado", () => {
    const html = renderList(loaded);

    const positions = TASKS.map((item) => html.indexOf(`>${item.title}</label>`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html).toContain(formatTaskCounter(3));
    // Estado não depende só de cor: caixa marcada + selo textual só na concluída.
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html.split(`>${messages["tarefa.selo_concluida"]}</span>`)).toHaveLength(2);
    expect(html).toContain('aria-label="Excluir tarefa Comprar pão"');
  });

  it("CA-12: sem tarefas mostra o estado vazio orientando a criar a primeira, sem contador", () => {
    const empty = boardReducer(initialBoardState, { type: "load_succeeded", tasks: [] });
    const html = renderList(empty);

    expect(html).toContain("Você ainda não tem tarefas");
    expect(html).toContain("Adicionar tarefa");
    expect(html).toContain("para criar a primeira");
    expect(html).not.toContain("<li");
    expect(html).not.toContain("0 tarefas");
  });

  it("CA-14: carregando mostra o texto de carregamento e nenhuma tarefa", () => {
    const html = renderList(initialBoardState);

    expect(html).toContain('role="status"');
    expect(html).toContain("Carregando suas tarefas...");
    expect(html).not.toContain("<li");
    expect(html).not.toContain("Tentar novamente");
  });

  it("CA-14: quando a busca falha mostra a mensagem de erro com 'Tentar novamente' e nenhuma tarefa da lista anterior", () => {
    const failed = boardReducer(
      boardReducer(loaded, { type: "load_started" }),
      { type: "load_failed" },
    );
    const html = renderList(failed);

    expect(html).toContain('role="alert"');
    expect(html).toContain("Não foi possível carregar suas tarefas.");
    expect(html).toMatch(/<button[^>]*>Tentar novamente<\/button>/);
    expect(html).not.toContain("<li");
    expect(html).not.toContain('type="checkbox"');
    for (const item of TASKS) expect(html).not.toContain(item.title);
  });

  it("CA-14: ao tentar novamente o botão continua na tela (ocupado) e segue sem lista parcial", () => {
    const retrying = boardReducer(
      boardReducer(loaded, { type: "load_failed" }),
      { type: "load_started" },
    );
    const html = renderList(retrying);

    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Tentar novamente<\/button>/);
    expect(html).toContain("Carregando suas tarefas...");
    expect(html).not.toContain("<li");
  });

  it("CA-19: falha ao concluir mantém a caixa desmarcada e mostra o erro junto à tarefa", () => {
    const target = TASKS[0];
    if (!target) throw new Error("sem tarefa");
    const failed = boardReducer(
      boardReducer(loaded, { type: "task_update_started", id: target.id }),
      { type: "task_update_failed", id: target.id },
    );
    const html = renderList(failed);

    expect(html).toContain("Não foi possível atualizar a tarefa. Tente novamente.");
    expect(html.match(/checked=""/g)).toHaveLength(1);
  });

  it("CA-21: falha ao excluir mantém a tarefa na lista e mostra o erro junto a ela", () => {
    const target = TASKS[0];
    if (!target) throw new Error("sem tarefa");
    const failed = [
      { type: "delete_requested", id: target.id } as const,
      { type: "delete_started" } as const,
      { type: "task_delete_failed", id: target.id } as const,
    ].reduce(boardReducer, loaded);
    const html = renderList(failed);

    expect(taskInDeleteDialog(failed)).toBeNull();
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html).toContain("Não foi possível excluir a tarefa. Ela foi mantida.");
  });
});

describe("C1 diálogo de exclusão (HTML renderizado + reducer)", () => {
  function renderDialog(state: BoardState): string {
    const target = taskInDeleteDialog(state);
    if (!target) return "";
    return renderToStaticMarkup(
      createElement(DeleteDialog, {
        taskTitle: target.title,
        isDeleting: state.deleteDialog?.status === "deleting",
        onCancel: noop,
        onConfirm: noop,
      }),
    );
  }

  it("RN-09: pedir a exclusão abre a confirmação com o título da tarefa, Cancelar antes de Excluir tarefa", () => {
    const target = TASKS[0];
    if (!target) throw new Error("sem tarefa");
    const asking = boardReducer(loaded, { type: "delete_requested", id: target.id });
    const html = renderDialog(asking);

    expect(html).toContain("Excluir tarefa?");
    expect(html).toContain(
      formatDeleteText("Comprar pão").replaceAll('"', "&quot;"),
    );
    expect(html.indexOf(">Cancelar</button>")).toBeGreaterThan(0);
    expect(html.indexOf(">Excluir tarefa</button>")).toBeGreaterThan(
      html.indexOf(">Cancelar</button>"),
    );
    // Nada foi excluído só por pedir.
    expect(asking.tasks).toHaveLength(3);
  });

  it("CA-22: cancelar na confirmação fecha o diálogo e a tarefa continua na lista", () => {
    const target = TASKS[0];
    if (!target) throw new Error("sem tarefa");
    const asking = boardReducer(loaded, { type: "delete_requested", id: target.id });
    const cancelled = boardReducer(asking, { type: "delete_cancelled" });

    expect(renderDialog(cancelled)).toBe("");
    expect(cancelled.tasks).toEqual(TASKS);
    const html = renderList(cancelled);
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html).toContain(">Comprar pão</label>");
    expect(html).not.toContain(messages["tarefa.erro.excluir"]);
  });

  it("CA-20: confirmada a exclusão, a tarefa sai da lista e o diálogo fecha", () => {
    const target = TASKS[0];
    if (!target) throw new Error("sem tarefa");
    const deleted = [
      { type: "delete_requested", id: target.id } as const,
      { type: "delete_started" } as const,
      { type: "task_deleted", id: target.id } as const,
    ].reduce(boardReducer, loaded);

    expect(renderDialog(deleted)).toBe("");
    const html = renderList(deleted);
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).not.toContain(">Comprar pão</label>");
  });
});

describe("Microcopy (docs/02-ux.md, seção 6)", () => {
  const ux = readFileSync(new URL("../../docs/02-ux.md", import.meta.url), "utf8");
  const section = ux.slice(ux.indexOf("## 6. Microcopy"), ux.indexOf("## 7."));
  const documented = new Map<string, string>();
  for (const line of section.split("\n")) {
    const match = /^\| `([^`]+)` \| (.+?) \| [^|]+ \|$/.exec(line);
    if (match?.[1] && match[2]) documented.set(match[1], match[2]);
  }

  it("UX-6: a tabela de microcopy foi lida do documento", () => {
    expect(documented.size).toBeGreaterThanOrEqual(45);
    expect(documented.get("auth.erro.senha_curta")).toBe(
      "Senha curta demais. Use pelo menos 8 caracteres.",
    );
  });

  it("UX-6: todo texto do app é idêntico ao do documento de UX", () => {
    const fromApp = new Map<string, string>(Object.entries(messages));
    fromApp.set("lista.contador", `${formatTaskCounter(1).replace("1", "{n}")} / ${formatTaskCounter(2).replace("2", "{n}")}`);
    fromApp.set("excluir.texto", formatDeleteText("{titulo}"));

    const differences: string[] = [];
    for (const [key, text] of documented) {
      if (fromApp.get(key) !== text) {
        differences.push(`${key}: UX="${text}" app="${fromApp.get(key) ?? "(ausente)"}"`);
      }
    }
    expect(differences).toEqual([]);
  });
});
