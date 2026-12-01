// The ChatGPT-drawn icons (cut by tools/art/cut_icons.py) as image URLs, keyed by name.
import logoOrderUp from '../assets/logo_orderup.webp';
import logoSublime from '../assets/logo_sublime.webp';

const files = import.meta.glob('../assets/icons/*.{png,webp}', { eager: true, import: 'default' }) as Record<string, string>;
export const ICONS: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) ICONS[path.split('/').pop()!.replace(/\.(png|webp)$/, '')] = url;

export const LOGO_ORDERUP = logoOrderUp;
export const LOGO_SUBLIME = logoSublime;
ICONS.logo_sublime = logoSublime;
