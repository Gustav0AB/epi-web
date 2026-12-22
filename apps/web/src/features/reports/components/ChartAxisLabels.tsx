/** Break labels on words and split exceptionally long words without losing text. */
export function wrapAxisLabel(value: string, maxLength = 14): string[] {
  const words = value.trim().split(/\s+/u).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const chars = Array.from(word);
    if (chars.length > maxLength) {
      if (line) { lines.push(line); line = ""; }
      while (chars.length > maxLength) lines.push(chars.splice(0, maxLength).join(""));
      line = chars.join("");
    } else if (!line) line = word;
    else if (Array.from(line).length + 1 + chars.length <= maxLength) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

type TickProps = { x?: number; y?: number; payload?: { value?: unknown } };
export function WrappedHorizontalTick({ x = 0, y = 0, payload, maxLength = 12 }: TickProps & { maxLength?: number }) {
  const label = String(payload?.value ?? "");
  return <text x={x} y={y + 8} textAnchor="middle" fill="#687072" fontSize={10} aria-label={label}>{wrapAxisLabel(label, maxLength).map((line, index) => <tspan key={index} x={x} dy={index === 0 ? 0 : 12}>{line}</tspan>)}</text>;
}
export function WrappedVerticalTick({ x = 0, y = 0, payload }: TickProps) {
  const label = String(payload?.value ?? "");
  const lines = wrapAxisLabel(label, 20);
  return <text x={x - 6} y={y - (lines.length - 1) * 6} textAnchor="end" fill="#687072" fontSize={10} aria-label={label}>{lines.map((line, index) => <tspan key={index} x={x - 6} dy={index === 0 ? 0 : 12}>{line}</tspan>)}</text>;
}
export function verticalAxisHeight(labels: string[], minHeight = 190): number {
  const rowHeight = Math.max(30, ...labels.map(label => wrapAxisLabel(label, 20).length * 12 + 12));
  return Math.max(minHeight, labels.length * rowHeight + 72);
}
