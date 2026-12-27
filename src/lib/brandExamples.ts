export interface BrandExample {
  id: string;
  title: string;
  image: string;
  description: string;
  principles: string[];
  source: { campaign: string; date: string; sha256: string; status?: 'sent' | 'unverified'; kind?: string };
  kind: string;
  archiveOnly?: boolean;
}

export interface BrandPresentation {
  baseLogoPackage?: {
    label: string;
    provenance: string;
    preview: string;
    previewBackground: string;
    files: { label: string; url: string; filename: string; sha256: string; bytes: number; width?: number; height?: number }[];
  };
  heroPoster?: { videoUrl: string; image: string; timeSeconds: number; sha256: string };
  logoRoles: Partial<Record<'circle' | 'dark' | 'light' | 'white' | 'black' | 'ring' | 'square' | 'glow' | 'holiday', string>>;
  logoLabels?: Partial<Record<keyof BrandPresentation['logoRoles'], string>>;
  featuredGraphics: string[];
  usageNotes?: Record<string, string>;
  vectorNote?: string;
  examples: BrandExample[];
}

// These are curated presentation choices, separate from saved logo approval/categories.
// A gym without a supplied presentation continues to use its current saved assets.
const presentations = import.meta.glob<BrandPresentation>('/public/brand-examples/*/manifest.json', { eager: true, import: 'default' });

export function brandPresentation(code: string): BrandPresentation | undefined {
  return presentations[`/public/brand-examples/${code}/manifest.json`];
}

/** A saved frame only belongs to the exact video it was captured from. */
export function heroPoster(code: string, videoUrl: string, fallback?: string): string | undefined {
  const poster = brandPresentation(code)?.heroPoster;
  return poster?.videoUrl === videoUrl ? poster.image : fallback;
}

export function exampleProvenance(example: BrandExample): string {
  const source = example.source.status === 'sent'
    ? `Source campaign sent ${example.source.date}.`
    : `Source design: ${example.source.date}. Send status unverified.`;
  return `${source} ${example.archiveOnly
    ? 'The original design and historical wording are preserved as an archive reference; offers are not current.'
    : 'Layout and typography have been adapted for this guide; this is a design reference.'}`;
}

/** Only curated file-to-role matches receive usage guidance. */
export function logoUsage(code: string, url: string): string | undefined {
  const presentation = brandPresentation(code);
  if (presentation?.usageNotes?.[url]) return presentation.usageNotes[url];
  const roles = presentation?.logoRoles;
  if (!roles) return undefined;
  const guidance: Record<keyof BrandPresentation['logoRoles'], string> = {
    circle: 'Email headers, signatures & profile images',
    ring: 'Framed badges & profile images',
    square: 'Square layouts & social tiles',
    dark: 'Use this logo on a dark background.',
    light: 'Use this logo on a light background.',
    white: 'One-color artwork on dark backgrounds',
    black: 'One-color artwork on light backgrounds',
    glow: 'Glow treatments for campaign headers',
    holiday: 'Seasonal campaigns',
  };
  const role = (Object.keys(roles) as (keyof typeof roles)[]).find(key => roles[key] === url);
  return role ? guidance[role] : undefined;
}
