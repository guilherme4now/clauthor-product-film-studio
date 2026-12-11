/** Image 1 is always the customer's identity; Image 2 only supplies the set. */
export function adaptScenePromptForSubjectFirst(rawPrompt: string): string {
  const alreadySubjectFirst = /Image\s*1\s*\(the real customer\)/i.test(rawPrompt);
  const remapped = alreadySubjectFirst ? rawPrompt : rawPrompt
    .replace(/\bImage\s*1\b/gi, '__SCENE_TEMPLATE__')
    .replace(/\bImage\s*2\b/gi, 'Image 1 (the real customer)')
    .replace(/__SCENE_TEMPLATE__/g, 'Image 2 (the scene template)');
  return remapped
    .replace(/\bflowing hair\b/gi, 'the exact real hair from Image 1 (the real customer)')
    .replace(/\bplayful kiss-face pose\b/gi, 'the natural expression from Image 1 (the real customer)')
    .replace(/\bwith a cute playful pout\b/gi, 'with their natural expression from Image 1 (the real customer)')
    .replace(/\b(?:warm radiant smile|radiant smile|bright smile|laughing smile|warm laugh)\b/gi, 'their natural expression/smile from Image 1 (the real customer)')
    + ' Completely erase the template person in Image 2. Preserve the exact face, expression, hair, and body from Image 1; preserve their head angle when a new pose would change their identity. Borrow only the set, lighting and clothing from Image 2, never its face.';
}