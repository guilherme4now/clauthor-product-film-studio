export type WorkspaceConversationMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

export function appendConversationMessage(
  messages: WorkspaceConversationMessage[],
  role: WorkspaceConversationMessage['role'],
  text: string,
  id: string = crypto.randomUUID(),
): WorkspaceConversationMessage[] {
  const normalized = text.trim();
  if (!normalized || messages.some(message => message.id === id)) return messages;
  return [...messages, { id, role, text: normalized }];
}

/** Previous universal-chat messages are still saved and visible on demand.
 * Never mix their suggestions and status into the currently opened studio. */
export function partitionStudioMessages(messages: WorkspaceConversationMessage[], boundaryId: string | null) {
  const boundary = boundaryId ? messages.findIndex(message => message.id === boundaryId) : -1;
  return { previous: messages.slice(0, boundary + 1), current: messages.slice(boundary + 1) };
}
