export type WebReferenceResult = {
  id: string;
  title: string;
  author: string;
  source: string;
  url: string;
  thumbnailUrl?: string;
  previewVideoUrl?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  licenseLabel: string;
  importable: boolean;
};

type PexelsVideoFile = {
  link?: string;
  quality?: string;
  width?: number;
  height?: number;
  file_type?: string;
};

type PexelsVideoItem = {
  id?: number;
  url?: string;
  image?: string;
  duration?: number;
  width?: number;
  height?: number;
  user?: { name?: string };
  video_files?: PexelsVideoFile[];
};

async function analyzeExternalVideoUrl(rawUrl: string): Promise<WebReferenceResult | null> {
  try {
    const parsed = new URL(rawUrl);
    const oembedUrl = `https://noembed.com/embed?url=${encodeURIComponent(parsed.toString())}`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) {
      return {
        id: `url-${Date.now()}`,
        title: parsed.hostname.replace(/^www\./, ''),
        author: parsed.hostname,
        source: parsed.hostname.replace(/^www\./, ''),
        url: parsed.toString(),
        licenseLabel: 'Referência visual externa (uso editorial / sem download)',
        importable: false,
      };
    }
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      provider_name?: string;
      thumbnail_url?: string;
    };
    return {
      id: `url-${Date.now()}`,
      title: data.title || parsed.hostname,
      author: data.author_name || parsed.hostname,
      source: data.provider_name || parsed.hostname.replace(/^www\./, ''),
      url: parsed.toString(),
      thumbnailUrl: data.thumbnail_url,
      licenseLabel: 'Referência visual externa (uso editorial / sem download)',
      importable: false,
    };
  } catch {
    return null;
  }
}

async function searchPexelsVideos(query: string): Promise<WebReferenceResult[]> {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return [];
  try {
    const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=6&orientation=portrait`;
    const res = await fetch(url, {
      headers: { Authorization: apiKey },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as { videos?: PexelsVideoItem[] };
    return (payload.videos ?? []).map((video, index) => {
      const mp4 =
        video.video_files?.find((f) => f.file_type === 'video/mp4' && f.quality === 'hd') ??
        video.video_files?.find((f) => f.file_type === 'video/mp4') ??
        video.video_files?.[0];
      return {
        id: `pexels-${video.id ?? index}`,
        title: `Referência visual · ${query}`,
        author: video.user?.name || 'Pexels Creator',
        source: 'Pexels',
        url: video.url || 'https://www.pexels.com',
        thumbnailUrl: video.image,
        previewVideoUrl: mp4?.link,
        durationSeconds: video.duration,
        width: mp4?.width ?? video.width,
        height: mp4?.height ?? video.height,
        licenseLabel: 'Licença Pexels (uso comercial autorizado)',
        importable: Boolean(mp4?.link),
      };
    });
  } catch {
    return [];
  }
}

export async function searchAudiovisualReferencesServer(query: string): Promise<{
  ok: boolean;
  provider: 'pexels' | 'oembed' | 'curated-search';
  results: WebReferenceResult[];
  note: string;
}> {
  const trimmed = query.trim();
  if (/^https?:\/\/\S+/i.test(trimmed)) {
    const analyzed = await analyzeExternalVideoUrl(trimmed);
    return {
      ok: true,
      provider: 'oembed',
      results: analyzed ? [analyzed] : [],
      note: 'Link analisado via metadados públicos. Vídeos de terceiros servem apenas como referência visual.',
    };
  }

  const pexelsResults = await searchPexelsVideos(trimmed);
  if (pexelsResults.length > 0) {
    return {
      ok: true,
      provider: 'pexels',
      results: pexelsResults,
      note: 'Resultados licenciados via Pexels API (importação autorizada para edição).',
    };
  }

  const encoded = encodeURIComponent(trimmed);
  return {
    ok: true,
    provider: 'curated-search',
    results: [
      {
        id: 'search-pexels',
        title: `Vídeos verticais livres para "${trimmed}"`,
        author: 'Pexels Video Library',
        source: 'Pexels',
        url: `https://www.pexels.com/search/videos/${encoded}/`,
        licenseLabel: 'Uso livre / comercial (conforme licença do autor)',
        importable: false,
      },
      {
        id: 'search-youtube',
        title: `Referências comerciais e transições: "${trimmed}"`,
        author: 'YouTube Search',
        source: 'YouTube',
        url: `https://www.youtube.com/results?search_query=${encoded}+reels+commercial`,
        licenseLabel: 'Referência visual externa (apenas inspiração)',
        importable: false,
      },
      {
        id: 'search-tiktok',
        title: `Tendências de formato curto: "${trimmed}"`,
        author: 'TikTok Creative Center',
        source: 'TikTok',
        url: `https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en`,
        licenseLabel: 'Referência visual externa (apenas inspiração)',
        importable: false,
      },
    ],
    note: 'Configure PEXELS_API_KEY no servidor para pré-visualização e importação direta com licença livre. Links externos são apenas inspiração visual.',
  };
}
