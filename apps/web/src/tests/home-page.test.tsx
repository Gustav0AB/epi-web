import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { HomePage } from "../pages/HomePage";

it("shows calendar-year site filters while the dashboard loads", () => {
 const html = renderToStaticMarkup(<MemoryRouter><HomePage /></MemoryRouter>);
 for (const label of ["Panorama del sitio", "Sitio", "Año", "Programa"]) expect(html).toContain(label);
 expect(html).not.toContain("Nombre del participante");
});
