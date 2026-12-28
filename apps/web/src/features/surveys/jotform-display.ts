/** Render Jotform markup as plain text without changing stored option values. */
export function jotformDisplayText(value: string): string {
  return value.replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/<br\s*\/?\s*>|<\/(?:div|p|li|h[1-6])\s*>/gi, " ").replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*?)?\s*\/?>/gi, "").replace(/ {2,}/g, " ").trim();
}
