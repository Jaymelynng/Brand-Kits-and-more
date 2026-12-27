import type { GymWithColors } from "@/hooks/useGyms";

export type CopyWhat = "colors" | "logos" | "both" | "colors-main";
export type CopyStyle = "named" | "bare";

/** Color shortcuts default to every saved palette. A stale selection must never widen the copy. */
export function paletteScope(gyms: GymWithColors[], codes?: ReadonlySet<string>) {
  return gyms.filter(g => g.colors.length > 0 && (!codes?.size || codes.has(g.code)));
}

const sortedLogos = (gym: GymWithColors) =>
  [...(gym.logos || [])].sort(
    (a, b) => Number(!!b.is_main_logo) - Number(!!a.is_main_logo)
  );

/** One place that decides what a copy contains. */
export const buildCopyText = (
  gyms: GymWithColors[],
  what: CopyWhat,
  style: CopyStyle,
  origin?: string
): string => {
  const blocks = gyms.map((gym) => {
    const lines: string[] = [];
    const heading = `${gym.name} (${gym.code}):`;

    if (what === "colors-main") {
      const main = (gym.logos || []).find((logo) => logo.is_main_logo);
      const url = main?.file_url;
      const mainUrl = url && origin ? new URL(url, origin).href : url;
      return [heading, "Colors:", ...(gym.colors || []).map((c) => c.color_hex),
        `Main logo URL: ${mainUrl || "Not set"}`].join("\n");
    }

    if (what === "colors" || what === "both") {
      const hexes = (gym.colors || []).map((c) => c.color_hex);
      if (style === "named") {
        lines.push(heading);
        if (what === "both") lines.push("Colors:");
        lines.push(...hexes);
      } else {
        lines.push(...hexes);
      }
    }

    if (what === "logos" || what === "both") {
      const logos = sortedLogos(gym);
      if (style === "named") {
        if (what === "logos") lines.push(heading);
        if (what === "both" && logos.length > 0) lines.push("Logos:");
        logos.forEach((l) => lines.push(`${l.filename || "logo"}: ${l.file_url}`));
      } else {
        logos.forEach((l) => lines.push(l.file_url));
      }
    }

    return lines.join("\n");
  });

  return blocks.filter(Boolean).join("\n\n");
};

export const countCopy = (gyms: GymWithColors[], what: CopyWhat) => {
  const colors =
    what === "logos" ? 0 : gyms.reduce((n, g) => n + (g.colors?.length || 0), 0);
  const logos =
    what === "colors" ? 0 : gyms.reduce((n, g) => n + (what === "colors-main"
      ? Number(!!g.logos?.some((logo) => logo.is_main_logo && logo.file_url))
      : (g.logos?.length || 0)), 0);
  return { gyms: gyms.length, colors, logos };
};
