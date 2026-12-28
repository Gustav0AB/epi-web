import { describe, expect, it } from "vitest";
import { jotformDisplayText } from "../features/surveys/jotform-display";

describe("texto mostrado de Jotform", () => {
  it("elimina las etiquetas strong y conserva el texto y espacios", () => {
    expect(jotformDisplayText('Antes <strong class="bold">del</strong> curso <STRONG> </STRONG>')).toBe("Antes del curso");
    expect(jotformDisplayText("Texto sin etiquetas")).toBe("Texto sin etiquetas");
  });
  it("limpia etiquetas y entidades sin alterar los valores originales", () => {
    expect(jotformDisplayText("<div><strong>Muy</strong> <span>bueno</span></div><p>Otro&nbsp;valor</p>")).toBe("Muy bueno Otro valor");
    expect(jotformDisplayText("&lt;span&gt;Sí&lt;/span&gt;")).toBe("Sí");
  });
  it("elimina otras etiquetas sin perder su contenido", () => {
    expect(jotformDisplayText("<stronger> texto </stronger>")).toBe("texto");
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SurveySetupReview } from "../features/surveys/SurveySetupReview";
it("muestra las preguntas y respuestas sin alterar los valores originales", () => {
  const source = { externalId: "q", text: "Texto <strong>importante</strong>", type: "ONE_ANSWER" as const, role: "INFORMATIONAL" as const, options: ["<strong>Respuesta</strong>"] };
  const html = renderToStaticMarkup(createElement(SurveySetupReview, { questions: [source], quality: false }));
  expect(html).toContain("Texto importante");
  expect(html).toContain("Respuesta");
  expect(html).not.toContain("&lt;strong&gt;");
  expect(source.options[0]).toBe("<strong>Respuesta</strong>");
});
