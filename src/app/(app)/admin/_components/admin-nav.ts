import {
  Download,
  Flag,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  RadioTower,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

export type AdminTabId =
  | "overview"
  | "reports"
  | "verifications"
  | "support"
  | "security"
  | "emails"
  | "mesh"
  | "serr"
  | "users";

export interface AdminTab {
  id: AdminTabId;
  label: string;
  icon: typeof LayoutDashboard;
}

export const ADMIN_TABS: AdminTab[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "reports", label: "Reports", icon: Flag },
  { id: "verifications", label: "Verifications", icon: ShieldCheck },
  { id: "support", label: "Support", icon: LifeBuoy },
  { id: "security", label: "Security", icon: ShieldAlert },
  { id: "emails", label: "Emails", icon: Mail },
  { id: "mesh", label: "Store / Mesh", icon: RadioTower },
  { id: "serr", label: "SERR", icon: Download },
  { id: "users", label: "Users", icon: Users },
];

export function parseAdminTab(value: string | null): AdminTabId {
  // Legacy deep links from the previous single-page admin.
  if (value === "operations") return "reports"; // contract disputes live with reports now
  if (value === "compliance") return "serr";
  if (value === "members") return "users";
  return (ADMIN_TABS.some((tab) => tab.id === value) ? value : "overview") as AdminTabId;
}
