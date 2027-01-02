import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  appendUnifiedConversation,
  startNewUnifiedConversation,
  buildCloudContinuityPayload,
  hydrateOnboardingFromCloud,
  syncUnifiedConversation,
  syncChatBrandSelection,
  loadOnboardingSession,
  mapStudioTypeToAlbumId,
  markGuidedTourCompleted,
  saveSitePlanSelection,
  saveStudioAlbumDraft,
  setPostAlbumOfferState,
  shouldAutoStartGuidedTour,
  shouldShowPostAlbumOffer,
  UNIFIED_SESSION_KEY,
} from "@/lib/onboarding/unified-session";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER } from "@/lib/billing/pricing-catalog";
import { supabase } from "@/lib/supabase";
import { publicAlbumOrderHref } from "@/lib/studio/public-album-route";
import { QuickAccountModal } from "@/components/auth/quick-account-modal";
import { UnifiedStudioChat } from "@/components/studio/unified-studio-chat";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signUp: vi.fn().mockResolvedValue({
        data: { user: { id: "user-123" }, session: { access_token: "tok" } },
        error: null,
      }),
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: { id: "user-123" }, session: { access_token: "tok" } },
        error: null,
      }),
    },
    from: vi.fn().mockReturnValue({
      upsert: vi.fn().mockResolvedValue({ error: null }),
    }),
  },
}));

describe("Clauthor Unified Onboarding & Conversion Flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("keeps a new chat empty after refresh and stale cloud hydration without deleting the album, plan or prior transcript", () => {
    saveSitePlanSelection({ planId: "scale", billing: "annual" });
    saveStudioAlbumDraft({ albumId: mapStudioTypeToAlbumId("produto"), uploadedImageName: "produto.jpg" });
    appendUnifiedConversation("user", "Minha conversa anterior");
    const old = buildCloudContinuityPayload();
    const reset = startNewUnifiedConversation();
    expect(reset.conversation).toEqual([]);
    expect(loadOnboardingSession().conversation).toEqual([]);
    expect(loadOnboardingSession().previousConversation?.messages[0].text).toBe("Minha conversa anterior");
    const merged = hydrateOnboardingFromCloud({ clauthor_continuity: old });
    expect(merged.conversation).toEqual([]);
    expect(merged.albumDraft?.uploadedImageName).toBe("produto.jpg");
    expect(merged.selectedPlan?.planId).toBe("scale");
    const cloud = buildCloudContinuityPayload();
    expect(cloud.conversation).toEqual([]);
    expect(cloud.conversationResetAt).toBe(reset.conversationResetAt);
    expect(cloud).not.toHaveProperty("previousConversation");
    startNewUnifiedConversation();
    expect(loadOnboardingSession().previousConversation?.messages[0].text).toBe("Minha conversa anterior");
    syncUnifiedConversation([{ id: "new", role: "user", text: "Nova conversa" }]);
    expect(hydrateOnboardingFromCloud({ clauthor_continuity: old }).conversation[0].id).toBe("new");
  });

  it("honors explicit empty chats from the cloud but still recovers legacy sessions on a new device", () => {
    appendUnifiedConversation("user", "Conversa antiga");
    const old = buildCloudContinuityPayload();
    window.localStorage.clear();
    expect(hydrateOnboardingFromCloud({ clauthor_continuity: old }).conversation).toHaveLength(1);
    const cloudReset = { ...old, conversation: [], conversationResetAt: "2099-01-01T00:00:00.000Z", updatedAt: "2099-01-01T00:00:00.000Z" };
    const merged = hydrateOnboardingFromCloud({ clauthor_continuity: cloudReset });
    expect(merged.conversation).toEqual([]);
    expect(merged.previousConversation?.messages[0].text).toBe("Conversa antiga");
    expect(hydrateOnboardingFromCloud({ clauthor_continuity: old }).conversation).toEqual([]);
  });

  it("keeps the active conversation scoped to its authenticated owner", () => {
    hydrateOnboardingFromCloud({}, "alice");
    syncUnifiedConversation([{id:"alice-message",role:"user",text:"Private Alice"}], "alice");
    const remote = {...buildCloudContinuityPayload(), conversation:[{id:"bob-message",role:"user" as const,text:"Private Bob"}]};
    const switched = hydrateOnboardingFromCloud({clauthor_continuity:remote}, "bob");
    expect(switched.conversation.map(m=>m.text)).toEqual(["Private Bob"]);
    expect(loadOnboardingSession().conversationOwnerId).toBe("bob");
    expect(hydrateOnboardingFromCloud({}, "charlie").conversation).toEqual([]);
  });

  it("restores the selected company from cloud and never carries it into another account", () => {
    hydrateOnboardingFromCloud({}, "alice");
    syncUnifiedConversation([{id:"a",role:"user",text:"Café",brandProjectId:"cafe"}], "alice");
    syncChatBrandSelection("alice","cafe");
    const snapshot = buildCloudContinuityPayload();
    expect(snapshot.conversationBrandProjectId).toBe("cafe");
    localStorage.clear();
    const restored = hydrateOnboardingFromCloud({clauthor_continuity:snapshot},"alice");
    expect(restored.conversationBrandProjectId).toBe("cafe");
    expect(restored.conversation[0].brandProjectId).toBe("cafe");
    syncChatBrandSelection("bob","other");
    expect(loadOnboardingSession().conversationBrandProjectId).toBe("cafe");
    const switched = hydrateOnboardingFromCloud({}, "bob");
    expect(switched.conversationBrandProjectId).toBeUndefined();
    expect(switched.conversation).toEqual([]);
  });

  it("backs up unverified legacy chats without exposing them to the signed-in account", () => {
    appendUnifiedConversation("user", "Legacy transcript");
    const session = hydrateOnboardingFromCloud({}, "new-account");
    expect(session.conversation).toEqual([]);
    const key = Object.keys(localStorage).find(k=>k.startsWith("clauthor:chat:legacy-unassigned:"));
    expect(key).toBeDefined();
    expect(localStorage.getItem(key!)).toContain("Legacy transcript");
  });

  it("Flow A: preserves selected plan and auto-starts guided tour only on first site visit", () => {
    saveSitePlanSelection({ planId: "scale", billing: "annual", planName: "Profissional" });
    const session = loadOnboardingSession();

    expect(session.entrySource).toBe("site");
    expect(session.selectedPlan).toEqual({
      planId: "scale",
      billing: "annual",
      planName: "Profissional",
    });
    expect(shouldAutoStartGuidedTour("site")).toBe(true);
    expect(shouldShowPostAlbumOffer("site", session)).toBe(false);

    markGuidedTourCompleted();
    expect(shouldAutoStartGuidedTour("site")).toBe(false);
  });

  it("Flow B: preserves album draft, uploaded preview, unified chat, suppresses generic tour, and respects offer dismissal", () => {
    saveStudioAlbumDraft({
      albumId: mapStudioTypeToAlbumId("produto"),
      stage: "result",
      step: "settings",
      themeName: "Natal Clássico",
      uploadedImageName: "perfume.jpg",
      uploadedImageDataUrl: "data:image/jpeg;base64,abc",
      prompt: "Quero fundo natalino elegante",
    });
    appendUnifiedConversation("user", "Quero fundo natalino elegante");
    appendUnifiedConversation("assistant", "Salvo no chat unificado!");

    const session = loadOnboardingSession();
    expect(session.entrySource).toBe("album");
    expect(session.albumDraft?.albumId).toBe("album-natal-produtos");
    expect(session.albumDraft?.uploadedImageName).toBe("perfume.jpg");
    expect(session.conversation).toHaveLength(2);
    expect(shouldAutoStartGuidedTour("album")).toBe(false);
    expect(shouldShowPostAlbumOffer("album", session)).toBe(true);

    const afterDismiss = setPostAlbumOfferState("dismissed");
    expect(shouldShowPostAlbumOffer("album", afterDismiss)).toBe(false);
  });

  it("Single album Pix offer is cleanly configurable and separate from GLOBAL_PLANS", () => {
    expect(SINGLE_ALBUM_OFFER.postsCount).toBe(15);
    expect(SINGLE_ALBUM_OFFER.priceBrl).toBe(50);
    expect(SINGLE_ALBUM_OFFER.paymentMethod).toBe("pix");
    expect(GLOBAL_PLANS.map((p) => p.id)).toEqual(["essential", "scale", "enterprise"]);
  });

  it("QuickAccountModal renders Flow B copy, switches between Email & WhatsApp, and toggles Login mode", () => {
    const onSuccess = vi.fn();
    render(
      <QuickAccountModal
        open
        source="album"
        albumLabel="Álbum de Natal"
        onClose={vi.fn()}
        onSuccess={onSuccess}
      />,
    );

    expect(
      screen.getByText("Crie sua conta rápida para ver sua 1ª prévia grátis"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Criar minha conta e continuar/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /WhatsApp/i }));
    expect(screen.getByPlaceholderText("(11) 99999-9999")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Já tenho uma conta/i }));
    expect(screen.getByRole("button", { name: /Entrar e continuar/i })).toBeInTheDocument();
  });

  it.each([
    ["pets-natal", "album-pets"],
    ["mulher-no-natal", "album-natal-mulher"],
    ["homem-no-natal", "album-natal-homem"],
    ["produto-no-natal", "album-natal-produtos"],
    ["bebe-primeiro-natal", "album-natal-bebe"],
  ])("public %s account has no free-preview promise and confirms email back to the same campaign", async (slug, albumId) => {
    const signup = vi.mocked(supabase.auth.signUp);
    signup.mockResolvedValueOnce({ data: { user: { id: "user-test" }, session: null }, error: null } as Awaited<ReturnType<typeof supabase.auth.signUp>>);
    const onSuccess = vi.fn();
    render(<QuickAccountModal open source="album" publicAlbum={{ slug, albumId }} onClose={vi.fn()} onSuccess={onSuccess} />);
    expect(screen.getByText("Crie sua conta para continuar com seu álbum")).toBeInTheDocument();
    expect(screen.queryByText(/prévia grátis/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("voce@suaempresa.com"), { target: { value: "teste@example.invalid" } });
    fireEvent.change(screen.getByPlaceholderText("Mínimo de 6 caracteres"), { target: { value: "test-only-123" } });
    fireEvent.click(screen.getByRole("button", { name: /Criar minha conta e continuar/i }));
    await waitFor(() => expect(signup).toHaveBeenLastCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: window.location.origin + publicAlbumOrderHref(slug, albumId) }),
    })));
    expect(await screen.findByText(/Confirme o link enviado ao seu e-mail para continuar neste álbum/i)).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("does not overwrite an existing account cloud snapshot during quick login", async () => {
    appendUnifiedConversation("user", "Rascunho anterior deste navegador");
    vi.mocked(supabase.auth.updateUser).mockClear();
    const onSuccess = vi.fn();
    render(<QuickAccountModal open source="album" publicAlbum={{ slug: "pets-natal", albumId: "album-natal-pets" }} onClose={vi.fn()} onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole("button", { name: "Já tenho uma conta" }));
    fireEvent.change(screen.getByPlaceholderText("voce@suaempresa.com"), { target: { value: "teste@example.invalid" } });
    fireEvent.change(screen.getByPlaceholderText("Mínimo de 6 caracteres"), { target: { value: "test-only-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar e continuar" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ mode: "login" })));
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  it("UnifiedStudioChat persists messages into unified session for seamless dashboard continuity", () => {
    render(<UnifiedStudioChat albumContextLabel="Álbum de Natal" />);
    fireEvent.click(screen.getByRole("button", { name: /Chat IA do Estúdio/i }));

    const input = screen.getByLabelText("Mensagem para o chat do estúdio");
    fireEvent.change(input, { target: { value: "Quero legendas para Instagram" } });
    fireEvent.submit(input.closest("form")!);

    const raw = window.localStorage.getItem(UNIFIED_SESSION_KEY);
    expect(raw).toContain("Quero legendas para Instagram");
    expect(loadOnboardingSession().conversation.length).toBe(2);
  });
});
