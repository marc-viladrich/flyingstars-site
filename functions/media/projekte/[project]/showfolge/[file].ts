type ShowAssetContext = {
  request: Request & { cf?: { clientAcceptEncoding?: string } };
  next: () => Promise<Response>;
};

function acceptsGzip(header: string) {
  const encodings = new Map(header.split(',').map((entry) => {
    const [encoding, ...parameters] = entry.trim().toLowerCase().split(';');
    const weight = parameters.map((param) => param.trim()).find((param) => param.startsWith('q='));
    return [encoding, weight === undefined ? 1 : Number(weight.slice(2))];
  }));
  return (encodings.get('gzip') ?? encodings.get('*') ?? 0) > 0;
}

export async function onRequestGet({ request, next }: ShowAssetContext) {
  if (!new URL(request.url).pathname.endsWith('.fsb') || request.headers.has('Range')) return next();

  const asset = await next();
  if (asset.status !== 200 || !asset.body || asset.headers.has('Content-Encoding')) return asset;

  const headers = new Headers(asset.headers);
  if (!headers.get('Vary')?.split(',').some((value) => ['*', 'accept-encoding'].includes(value.trim().toLowerCase()))) {
    headers.append('Vary', 'Accept-Encoding');
  }
  const encodings = request.cf?.clientAcceptEncoding ?? request.headers.get('Accept-Encoding') ?? '';
  if (acceptsGzip(encodings)) {
    // The Workers runtime encodes the original stream according to Content-Encoding.
    headers.set('Content-Encoding', 'gzip');
    headers.delete('Content-Length');
    const tag = headers.get('ETag');
    if (tag && !tag.startsWith('W/')) headers.set('ETag', `W/${tag}`);
  }
  return new Response(asset.body, { headers });
}
