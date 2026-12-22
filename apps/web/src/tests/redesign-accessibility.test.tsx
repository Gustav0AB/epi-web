import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { Button, DatePicker, Modal, Table } from "@epi/ui";
import { TabNavigation, WorkspaceNavigationProvider, WorkspaceTabs } from "../shared/components/TabNavigation";

describe("redesign accessibility", () => {
  it("keeps table headers and mobile labels alongside row actions", () => {
    const html = renderToStaticMarkup(<Table rows={[{ id: "1", name: "Bosque" }]} keyExtractor={row => row.id} columns={[
      { key: "name", header: "Nombre" },
      { key: "actions", header: "", render: () => <Button>Editar</Button> },
    ]} />);
    expect(html).toContain('role="table"');
    expect(html).toContain('scope="col"');
    expect(html).toContain('class="epi-table-label" aria-hidden="true">Nombre');
    expect(html).toContain("Bosque");
    expect(html).toContain("Editar");
  });

  it("provides an accessible empty status without rendering row actions", () => {
    const html = renderToStaticMarkup(<Table rows={[]} keyExtractor={() => "unused"} emptyText="Sin cursos" columns={[
      { key: "name", header: "Nombre" },
    ]} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Sin cursos");
  });

  it("exposes modal state and a named date trigger", () => {
    expect(renderToStaticMarkup(<Modal open={false} title="Revisión" onClose={() => {}}>Contenido</Modal>)).toBe("");
    const modal = renderToStaticMarkup(<Modal open title="Revisión" onClose={() => {}}>Contenido</Modal>);
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain('aria-label="Revisión"');
    const date = renderToStaticMarkup(<DatePicker label="Desde" value="2026-11-12" onChange={() => {}} />);
    expect(date).toContain('aria-label="Desde"');
    expect(date).toContain('aria-expanded="false"');
    const labelId = date.match(/for="([^"]+)"/)?.[1];
    expect(labelId).toBeTruthy();
    expect(date).toContain(`id="${labelId}"`);
  });

  it("shows section navigation only inside its workspace", () => {
    const navigation = <TabNavigation label="Instrumentos" items={[{ to: "/instruments/forms", label: "Formularios" }]} />;
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={["/instruments/forms"]}>
      <WorkspaceNavigationProvider navigation={navigation}><WorkspaceTabs /></WorkspaceNavigationProvider>
    </MemoryRouter>);
    expect(html).toContain('aria-label="Instrumentos"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Formularios");
    expect(renderToStaticMarkup(<WorkspaceTabs />)).toBe("");
  });
});
