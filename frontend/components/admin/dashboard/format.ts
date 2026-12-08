import type { Locale } from "@/lib/locales";

/** Replaces `{name}` placeholders of a centralized text. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

export const intlLocale = (locale: Locale) => (locale === "fr" ? "fr-FR" : "en-GB");

/** Calendar days arrive as YYYY-MM-DD: they are formatted as dates, without a time zone shift. */
export const dayFormat = (locale: Locale, options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: "UTC" });
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`));
};

/** Monotone cubic curve (Fritsch–Carlson): it never overshoots, so a day without activity stays at zero. */
export function curve(points: [number, number][]) {
  if (points.length < 2) return points.length ? `M${points[0][0]},${points[0][1]}h0` : "";
  const slopes = points.slice(1).map(([x, y], index) => (y - points[index][1]) / (x - points[index][0]));
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === points.length - 1) return slopes[index - 1];
    return slopes[index - 1] * slopes[index] <= 0 ? 0 : (slopes[index - 1] + slopes[index]) / 2;
  });
  slopes.forEach((slope, index) => {
    if (slope === 0) { tangents[index] = 0; tangents[index + 1] = 0; return; }
    const a = tangents[index] / slope, b = tangents[index + 1] / slope, length = Math.hypot(a, b);
    if (length > 3) { tangents[index] = (3 * a * slope) / length; tangents[index + 1] = (3 * b * slope) / length; }
  });
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M${x},${y}`;
    const [px, py] = points[index - 1], third = (x - px) / 3;
    return `${path}C${px + third},${py + tangents[index - 1] * third} ${x - third},${y - tangents[index] * third} ${x},${y}`;
  }, "");
}
