import { site } from '../site.config';
import { icons, themeColor } from '../lib/site-icons';

export function GET() {
  return Response.json({
    name: site.name,
    short_name: site.name,
    start_url: '/',
    scope: '/',
    display: 'browser',
    theme_color: themeColor,
    background_color: themeColor,
    icons: icons.map(({ name, size }) => ({ src: `/${name}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  }, { headers: { 'Content-Type': 'application/manifest+json' } });
}
