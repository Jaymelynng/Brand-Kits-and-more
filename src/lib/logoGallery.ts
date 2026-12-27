import type { GymLogo } from "@/hooks/useGyms";
import type { BrandPresentation } from "./brandExamples";

// null is the opening view. [] is an explicit choice of All logos.
export function galleryCategories(
  selected: string[] | null, isAdmin: boolean, hasPrimary: boolean, filtering: boolean,
): string[] {
  return selected ?? (!isAdmin && hasPrimary && !filtering ? ['Primary logos'] : []);
}

// Presentation only. Keep the original filenames for downloads and editing.
export function logoTitles(code: string, logos: GymLogo[], presentation?: BrandPresentation): Map<string, string> {
  // A color recommendation describes the design underneath the logo. Name the
  // artwork itself when the gym has supplied a label for that exact file.
  const labels = new Map<string, string>();
  for (const role of Object.keys(presentation?.logoLabels ?? {}) as (keyof BrandPresentation['logoRoles'])[]) {
    const url = presentation?.logoRoles[role];
    const label = presentation?.logoLabels?.[role];
    if (url && label) labels.set(url, label);
  }
  const singlePrimary = logos.filter(l => l.variant === 'Primary logos').length === 1;
  const titles = new Map<string, string>();
  const counts = new Map<string, number>();
  const size = /\s*(?:-\s*)?(\d+\s*[x×]\s*\d+)$/i;
  const stem = (logo: GymLogo) => logo.filename.replace(/\.(?:png|jpe?g|webp|gif|svg|mp4|webm)$/i, '');
  for (const logo of logos) {
    let label = stem(logo).replace(size, '');
    if (code && label.slice(0, code.length).toUpperCase() === code.toUpperCase() && /^[\s_-]/.test(label.slice(code.length))) {
      label = label.slice(code.length).replace(/^[\s_-]+/, '');
    }
    label = label.replace(/^v\d+_/i, '')
      .replace(/__c(\d+)$/i, (_, n) => ` · ${logo.colorway || `Color ${n}`}`)
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+-\s+/g, ' · ').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/\b3d\b/gi, '3D')
      .replace(/^Circle · (.+?) with shadow$/i, '$1 circle with shadow')
      .replace(/^Horizontal · (.+)$/i, '$1 · Horizontal');
    const title = labels.get(logo.file_url) ?? (singlePrimary && logo.variant === 'Primary logos'
      ? 'Primary logo'
      : label.charAt(0).toUpperCase() + label.slice(1) || 'Logo');
    titles.set(logo.id, title);
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  // Distinguish similar designs using the saved size or color version.
  const copies = new Map<string, number>();
  for (const logo of logos) {
    const title = titles.get(logo.id)!;
    if (counts.get(title)! < 2) continue;
    const dimensions = stem(logo).match(size)?.[1];
    const colorVersion = stem(logo).match(/__c(\d+)$/i)?.[1];
    const copy = (copies.get(title) ?? 0) + 1;
    copies.set(title, copy);
    titles.set(logo.id, `${title} · ${dimensions || colorVersion || copy}`);
  }
  return titles;
}

/** Retired is its own view, never mixed into the active category selection. */
export function toggleGalleryCategory(selected: string[], name: string): string[] {
  if (name === 'Retired') return selected.includes(name) ? [] : [name];
  const active = selected.filter(value => value !== 'Retired');
  return active.includes(name) ? active.filter(value => value !== name) : [...active, name];
}
