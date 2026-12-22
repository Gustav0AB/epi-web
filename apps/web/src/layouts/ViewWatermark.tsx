import { useLocation } from "react-router-dom";
import Belize from "../assets/header-icon-belice.svg";
import CostaRica from "../assets/header-icon-cr.svg";
import Galapagos from "../assets/header-icon-galapagos.svg";
import Mexico from "../assets/header-icon-mexico.svg";
import Yellowstone from "../assets/header-icon-yell.svg";

// Decorative artwork is assigned by view, independently of site selection.
const artwork = [CostaRica, Belize, Galapagos, Mexico, Yellowstone];
const viewIndex: Record<string, number> = {
  home: 0, courses: 1, followup: 2, instructors: 3, instruments: 4,
  reports: 0, "organization-management": 1, "audit-log": 2,
  users: 3, settings: 4,
};

export function ViewWatermark() {
  const { pathname } = useLocation();
  const [, area = "home", section = ""] = pathname.split("/");
  const base = viewIndex[area] ?? 0;
  const offset = section ? Array.from(section).reduce((sum, char) => sum + char.charCodeAt(0), 0) : 0;
  const src = artwork[(base + offset) % artwork.length];
  return <img className="sge-watermark" src={src} alt="" aria-hidden="true" />;
}
