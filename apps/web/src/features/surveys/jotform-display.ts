/** Remove presentation markup without changing the original question or answer. */
export function jotformDisplayText(value: string): string {
  return value.replace(/<\/?strong\b[^>]*>/gi, "");
}
