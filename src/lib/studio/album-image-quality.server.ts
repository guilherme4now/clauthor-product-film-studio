type QualityInput = {
  customer: string;
  template?: string;
  output: string;
  category: string;
};

function imagePayload(url: string): string {
  const match = /^data:image\/[a-z0-9.+-]+;base64,([\s\S]+)$/i.exec(url);
  return match ? match[1].replace(/\s/g, '').replace(/=+$/, '') : url;
}

/**
 * Reject verbatim copies with a local comparison; no additional image upload,
 * AI request, or exposure of customer photos. This does not identify visually
 * similar or re-encoded images; those still require separate quality review.
 */
export function verifyAlbumImage(input: QualityInput): 'pass' | 'copy' | 'unavailable' {
  if (!input.output.trim()) return 'unavailable';
  const output = imagePayload(input.output);
  if (output === imagePayload(input.customer) ||
      (input.template && output === imagePayload(input.template))) return 'copy';
  return 'pass';
}
