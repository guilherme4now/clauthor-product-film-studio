<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Pages live in `src/routes`; `/en/...` and `/es/...` reuse the same page components through the `$lang` layout, and the language is derived from the URL in `__root.tsx`. Why: one component per page keeps the three languages in sync.
- Server logic ported from the original edge functions runs through one server function (`src/lib/backend/backend.functions.ts` → `dispatch.server.ts` → `handlers/*.server.ts`); the browser calls it with `invokeFunction()`. Public routes are only the external-assistant endpoint (`/api/public/gpt-action`) and the Evolution WhatsApp webhook (`/api/public/evolution/webhook`, shared secret in the URL). Why: keeps the original request/response contracts while running on the app's own server.
- Admin permission comes only from the protected `user_roles` table (`has_role`); `company_profiles.role` is a read-only mirror kept in sync by triggers. Why: a profile field must never grant admin.
- Signed-in pages (`/space`, `/admin`, `/tokens`) render client-side (`ssr: false`) and check access on load. Why: the session lives in the browser.
- WhatsApp agent replies: the Evolution webhook stores each answered message in `whatsapp_messages` (unique per instance + message id) before replying, and messages the agents should not answer are never stored; who gets answered is decided by the pure `src/lib/whatsapp/reply-rules.ts`. Evolution credentials come from server secrets first, admin-panel config second. Why: retries never double-reply, other people's chats stay private, and the rule stays testable.
