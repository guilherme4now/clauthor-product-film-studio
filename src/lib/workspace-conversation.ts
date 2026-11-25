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
  if (!normalized) return messages;
  return [...messages, { id, role, text: normalized }];
}
