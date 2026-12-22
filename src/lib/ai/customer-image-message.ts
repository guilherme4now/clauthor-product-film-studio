/** Strip technical provider/model names from end-user image generation messages; logs retain the original details. */
export function customerImageMessage(message: string): string {
  return message
    .replace(/Nano[\s_-]*Banana(?:\s*\(Google AI Studio\))?/gi, 'geração de imagens')
    .replace(/(?:google\/)?gemini-[\w.-]*image[\w.-]*/gi, 'geração de imagens')
    .replace(/Google AI Studio/gi, 'serviço de imagens');
}
