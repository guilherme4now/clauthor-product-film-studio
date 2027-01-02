export type WorkspaceConversationMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Explicitly assigned when the general assistant operates on a selected company. */
  brandProjectId?: string | null;
};

export function appendConversationMessage(
  messages: WorkspaceConversationMessage[],
  role: WorkspaceConversationMessage['role'],
  text: string,
  id: string = crypto.randomUUID(),
  brandProjectId?: string | null,
): WorkspaceConversationMessage[] {
  const normalized = text.trim();
  if (!normalized || messages.some(message => message.id === id)) return messages;
  return [...messages, { id, role, text: normalized, ...(brandProjectId !== undefined ? { brandProjectId } : {}) }];
}

/** Previous universal-chat messages are still saved and visible on demand.
 * Never mix their suggestions and status into the currently opened studio. */
export function partitionStudioMessages(messages: WorkspaceConversationMessage[], boundaryId: string | null) {
  const boundary = boundaryId ? messages.findIndex(message => message.id === boundaryId) : -1;
  return { previous: messages.slice(0, boundary + 1), current: messages.slice(boundary + 1) };
}

/** Only explicitly scoped messages may cross a brand switch, even after reload.
 * Legacy untagged history is never retroactively assigned to a company. */
export function scopeWorkspaceHistory(messages: WorkspaceConversationMessage[], projectId?: string, boundaryId?: string | null) {
  if (projectId) return messages.filter(message => message.brandProjectId === projectId);
  const boundary = boundaryId ? messages.findIndex(message => message.id === boundaryId) : -1;
  const eligible = boundaryId && boundary < 0 ? [] : messages.slice(boundary + 1);
  // Once explicit scope markers exist, unrelated tool replies and unverified
  // legacy messages must not be promoted to general-chat context.
  const hasKnownScope = messages.some(message => message.brandProjectId !== undefined);
  return eligible.filter(message => hasKnownScope ? message.brandProjectId === null : !message.brandProjectId);
}
