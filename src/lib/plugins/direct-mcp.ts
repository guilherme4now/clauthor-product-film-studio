export const DIRECT_MCP_PILOT_LIMIT = {perAccount:10,total:100} as const;
export const DIRECT_GITHUB_ENDPOINT='https://api.githubcopilot.com/mcp/readonly';
export const DIRECT_GITHUB_CALLBACK='https://clauthor.com/space?mcp_direct=github';
export type DirectGithubStatus={app:'github';status:'setup_required'|'disconnected'|'authorized'|'verified'|'paused';verifiedAt?:string};
export type DirectGithubPreview={login:string;items:{title:string}[];verifiedAt:string};
