import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Skeleton, Table } from "@epi/ui";

it("uses skeletons for content and a spinner only inside loading buttons", () => {
  const content = renderToStaticMarkup(<><Skeleton label="Cargando curso" /><Table loading rows={[]} keyExtractor={(_, i) => String(i)} columns={[{ key: "name", header: "Nombre" }]} /></>);
  expect(content).toContain('aria-busy="true"');
  expect(content).toContain("animate-pulse");
  expect(content).not.toContain("animate-spin");
  const button = renderToStaticMarkup(<Button loading>Guardar</Button>);
  expect(button).toContain("animate-spin");
});
