/** Official limited Google Workspace MCP endpoints for clients without interactive elicitation; read scopes only. */
export const GOOGLE_MCP_APPS = {
  gmail: { label: 'Gmail', endpoint: 'https://gmailmcp.googleapis.com/mcp/v1self', scope: 'https://www.googleapis.com/auth/gmail.readonly', tools: ['search_threads', 'get_message', 'get_thread'] },
  drive: { label: 'Google Drive', endpoint: 'https://drivemcp.googleapis.com/mcp/v1self', scope: 'https://www.googleapis.com/auth/drive.metadata.readonly', tools: ['list_recent_files', 'search_files'] },
  calendar: { label: 'Google Agenda', endpoint: 'https://calendarmcp.googleapis.com/mcp/v1self', scope: 'https://www.googleapis.com/auth/calendar.readonly', tools: ['list_calendars', 'list_events', 'get_event', 'search_events'] },
} as const;
export type GoogleMcpApp = keyof typeof GOOGLE_MCP_APPS;
export type GoogleMcpStatus = { app: GoogleMcpApp; status: 'setup_required' | 'disconnected' | 'authorized' | 'verified'; verifiedAt?: string; toolNames: string[] };
export const GOOGLE_MCP_IDS = ['gmail', 'drive', 'calendar'] as const;
export const GOOGLE_MCP_SCOPE_NOTICE = 'Apenas leitura. Nenhum e-mail, arquivo ou evento será enviado, modificado ou excluído.';

export type GoogleMcpPreviewItem = { title: string; detail?: string };
