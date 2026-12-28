# Google Workspace MCP (Clauthor)

This first rollout implements direct, server-only Google MCP 2026-07-28 stateless transport via the official limited `/mcp/v1self` endpoints without adding a new model provider or invoking the Lovable AI Gateway. It is not yet the Mastra orchestration runtime. The account connection and read preview are separate from future agent execution. All other legacy connectors stay unavailable until a real adapter exists. No writes, email sending, sharing, event creation or payments are enabled by these MCP tools.

## One-time administrator setup

1. In a Google Cloud project, enable Gmail API and Gmail MCP, Google Drive API and Drive MCP, and Google Calendar API and Calendar MCP. Configure OAuth branding, audience, test accounts and verification as needed for the requested read-only scopes. Enable the OAuth client's AI-powered agent option when required by Google.
2. Create a Web OAuth client with the exact redirect URI `https://clauthor.com/space?mcp_google=1` (use the actual production domain). Do not use wildcard redirect URLs.
3. In Lovable's server Secrets set `GOOGLE_MCP_CLIENT_ID`, `GOOGLE_MCP_CLIENT_SECRET`, `GOOGLE_MCP_REDIRECT_URI` and `GOOGLE_MCP_ENCRYPTION_KEY` (generate a random 32-byte value represented by 64 hex digits). Never paste them into chat or commit them. Existing Supabase service storage must be available. Rotating the key requires reauthorizing/re-encrypting connections; do not rotate it casually.
4. In an authenticated test account, open Apps, choose one service, authorize the read scope on Google's consent page, and verify. The status is verified only when an allowlisted provider tool performs a real read. The preview shows at most five titles accessible under Google's non-interactive policies (not a full account listing) in the Apps panel and does not add email content to conversation history.
5. Test two separate Clauthor accounts, a denied consent, revoked scopes and token renewal. Disconnect and confirm the Google authorization is revoked. Google may revoke other scopes granted to the same OAuth client; reverify those services before using them.

Official documentation: https://developers.google.com/workspace/guides/mcp-server-tools and https://developers.google.com/identity/protocols/oauth2/web-server .

## Next phase

Use Mastra `MCPClient` with the same per-user authorization and allowlists in a supported runtime; register each actual tool with the project context and server-side policy. Do not enable arbitrary MCP URLs/tool names, shared user credentials or client-supplied approval flags. Writes require one-time server-bound authorization for the exact operation. Test the runtime against Lovable's Worker target before deployment. No database schema changes are required for this rollout.
