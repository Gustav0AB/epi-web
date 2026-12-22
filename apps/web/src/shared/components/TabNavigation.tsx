import { NavLink } from "react-router-dom";
import { createContext, useContext, type ReactNode } from "react";

export const tabClass = (active: boolean) => `border-b-2 px-4 py-3 text-sm font-semibold ${active ? "border-primary-hover bg-[#e6eff1] text-primary" : "border-transparent text-gray-600 hover:bg-[#eeefea] hover:text-primary"}`;
export function TabNavigation({ label, items }: { label: string; items: { to: string; label: string }[] }) {
  return <nav aria-label={label} className="flex flex-wrap gap-1 border-b border-[#dcded7]">{items.map(item => <NavLink key={item.to} to={item.to} end className={({ isActive }) => tabClass(isActive)}>{item.label}</NavLink>)}</nav>;
}

const WorkspaceNavigationContext = createContext<ReactNode>(null);

export function WorkspaceNavigationProvider({ navigation, children }: { navigation: ReactNode; children: ReactNode }) {
  return <WorkspaceNavigationContext.Provider value={navigation}>{children}</WorkspaceNavigationContext.Provider>;
}

export function WorkspaceTabs() {
  const navigation = useContext(WorkspaceNavigationContext);
  return navigation ? <div className="sge-workspace-tabs">{navigation}</div> : null;
}
