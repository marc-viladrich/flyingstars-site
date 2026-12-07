export type FsbAssetContext = {
  request: Request & { cf?: { clientAcceptEncoding?: string } };
  env: { ASSETS: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> } };
  next: () => Promise<Response>;
};

function acceptsEncoding(header: string, target: string) {
  const encodings = new Map(header.split(',').map((entry) => {
    const [encoding, ...parameters] = entry.trim().toLowerCase().split(';');
    const weight = parameters.map((param) => param.trim()).find((param) => param.startsWith('q='));
    return [encoding, weight === undefined ? 1 : Number(weight.slice(2))];
  }));
  return (encodings.get(target) ?? encodings.get('*') ?? 0) > 0;
}

function ensureVaryAcceptEncoding(headers: Headers) {
  if (!headers.get('Vary')?.split(',').some((value) => ['*', 'accept-encoding'].includes(value.trim().toLowerCase()))) {
    headers.append('Vary', 'Accept-Encoding');
  }
}

export async function serveFsbAsset({ request, env, next }: FsbAssetContext) {
  const url = new URL(request.url);
  if (!url.pathname.endsWith('.fsb') || request.headers.has('Range')) return next();

  const encodings = request.cf?.clientAcceptEncoding ?? request.headers.get('Accept-Encoding') ?? '';

  // Serve pre-compressed Brotli-11 (.fsb.br) with zero runtime CPU when supported.
  if (acceptsEncoding(encodings, 'br') && env?.ASSETS?.fetch) {
    const brUrl = new URL(url.href);
    brUrl.pathname = `${url.pathname}.br`;
    const brAsset = await env.ASSETS.fetch(new Request(brUrl, { method: 'GET', headers: request.headers }));
    if (brAsset.status === 200 && brAsset.body) {
      const headers = new Headers(brAsset.headers);
      headers.set('Content-Type', 'application/octet-stream');
      headers.set('Content-Encoding', 'br');
      ensureVaryAcceptEncoding(headers);
      const tag = headers.get('ETag');
      if (tag && !tag.startsWith('W/')) headers.set('ETag', `W/${tag}`);
      return new Response(brAsset.body, { status: 200, headers, encodeBody: 'manual' } as ResponseInit);
    }
  }

  const asset = await next();
  if (asset.status !== 200 || !asset.body || asset.headers.has('Content-Encoding')) return asset;

  const headers = new Headers(asset.headers);
  ensureVaryAcceptEncoding(headers);
  if (acceptsEncoding(encodings, 'gzip')) {
    // The Workers runtime encodes the original stream according to Content-Encoding.
    headers.set('Content-Encoding', 'gzip');
    headers.delete('Content-Length');
    const tag = headers.get('ETag');
    if (tag && !tag.startsWith('W/')) headers.set('ETag', `W/${tag}`);
  }
  return new Response(asset.body, { headers });
}
