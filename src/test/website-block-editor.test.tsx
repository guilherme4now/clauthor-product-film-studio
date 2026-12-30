import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { WebsiteBlockEditor } from "@/components/brand-launch/website-block-editor";
import type { WebsiteBlock } from "@/lib/brand-launch/website";
const mocks = vi.hoisted(() => ({ propose: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/templates/site-chat-edit.functions", () => ({
  proposeSiteTextEdits: mocks.propose,
}));
afterEach(() => {
  cleanup();
  mocks.propose.mockReset();
});
describe("website block editor", () => {
  it("reviews scoped AI text and only saves after explicit approval", async () => {
    const block: WebsiteBlock = {
      id: "about",
      kind: "about",
      label: "Sobre",
      enabled: true,
      title: "Original",
      body: "Texto anterior",
    };
    const save = vi.fn(async () => {});
    mocks.propose.mockResolvedValue({ ok: true, changes: [{ key: "t0", value: "Novo título" }] });
    render(
      <WebsiteBlockEditor
        block={block}
        brandName="Empresa Teste"
        busy={false}
        onSave={save}
        onClose={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Melhorar somente esta seção com IA"), {
      target: { value: "Melhore o título" },
    });
    expect(mocks.propose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Gerar sugestão" }));
    await screen.findByText("Revise os textos sugeridos");
    expect(screen.getByDisplayValue("Original")).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar ao rascunho" }));
    expect(screen.getByDisplayValue("Novo título")).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar seção" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ ...block, title: "Novo título" }));
  });
  it("allows enabling a hidden section and adding real items without AI", async () => {
    const block: WebsiteBlock = {
      id: "testimonials",
      kind: "testimonials",
      label: "Depoimentos",
      enabled: false,
      items: [],
    };
    const save = vi.fn(async () => {});
    render(
      <WebsiteBlockEditor
        block={block}
        brandName="Empresa Teste"
        busy={false}
        onSave={save}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Gerar sugestão" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Exibir seção no site" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
    fireEvent.change(screen.getByLabelText("Item 1: título"), {
      target: { value: "Cliente real" },
    });
    fireEvent.change(screen.getByLabelText("Item 1: descrição"), {
      target: { value: "Texto autorizado" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar seção" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        ...block,
        enabled: true,
        items: [{ title: "Cliente real", description: "Texto autorizado" }],
      }),
    );
  });
});
