import {
  ArrowLeftRight,
  BadgePercent,
  Banknote,
  Boxes,
  ChartColumn,
  CircleHelp,
  ClipboardList,
  Contact,
  FileText,
  FileUser,
  FolderOpen,
  HandCoins,
  HeartHandshake,
  Headset,
  History,
  House,
  Languages,
  LayoutDashboard,
  MessagesSquare,
  Package,
  PackageMinus,
  PackagePlus,
  PackageSearch,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  type AppIcon,
  LifeBuoy,
} from "@/components/icons";
import { COURIER_FILE_PATH, LANABAGA_FILE_PATH, courierCanWork, lanabagaCanWork, sellerSeesLanaya, spaceHomePath } from "@/lib/auth/session-user";
import type { User, UserRole } from "@/types";

// ============================================================
// Pro navigation — the ONE source of truth.
//
// The desktop sidebar, the tablet drawer, the phone tab bar, the phone
// menu, the topbar context and the user menu are all derived from this
// file. Never declare a link list anywhere else.
//
// Visibility here is navigation comfort only: the API authorises every
// request, and RoleGuard keeps each space to its own role.
// ============================================================

export interface NavItem {
  /** Stable identifier, unique across the whole configuration. */
  id: string;
  /** Key of the `shell` namespace (`nav.*`), translated by `localizeWorkspace`. */
  label: string;
  /** Shorter label for the phone tab bar, when `label` does not fit. */
  shortLabel?: string;
  href: string;
  icon: AppIcon;
  /**
   * Rank in the phone tab bar (1 = first). Items without a rank live in the
   * phone menu. At most `MOBILE_TAB_COUNT` items per role are ranked.
   */
  mobilePriority?: number;
  /** Also offered in the user menu of the topbar. */
  inUserMenu?: boolean;
  /** Leaves the workspace (public help pages): no active state. */
  external?: boolean;
  /**
   * A count beside the label, asked to the server: the unread conversations
   * of the store or the courier, or of the Lanabaga; the orders that wait
   * for the seller.
   */
  badge?: "messages" | "lanabaga-messages" | "orders";
  /**
   * Hide the entry for this user. Must only read facts the session really
   * carries — never infer a permission from the role name.
   */
  visible?: (user: User) => boolean;
}

export interface NavGroup {
  id: string;
  /** Section heading. Omitted for the leading group. */
  label?: string;
  /** The section can be folded in the sidebar. */
  collapsible?: boolean;
  items: NavItem[];
}

export interface WorkspaceNavigation {
  role: UserRole;
  /** Name of the space, shown under the business name. */
  spaceLabel: string;
  /** Used when the session carries no business name. */
  fallbackName: string;
  home: string;
  groups: NavGroup[];
  /**
   * What this space starts most often ("Nouvelle course"), kept at the foot
   * of the sidebar and of the tablet drawer. A real destination, like every
   * entry: the page it opens carries its own button too.
   */
  action?: { label: string; href: string; icon: AppIcon };
  /** Full-screen routes on phones: the tab bar is hidden (chat composer). */
  immersiveRoutes: RegExp[];
}

/** Destinations in the phone tab bar; the last slot is always "Menu". */
export const MOBILE_TAB_COUNT = 4;

const vendor: WorkspaceNavigation = {
  role: "vendor",
  spaceLabel: "nav.spaces.vendor",
  fallbackName: "nav.fallbackNames.vendor",
  home: "/vendor/dashboard",
  immersiveRoutes: [/^\/vendor\/messages\/[^/]+$/],
  groups: [
    {
      id: "vendor-sales",
      items: [
        { id: "vendor-dashboard", label: "nav.dashboard", shortLabel: "nav.home", href: "/vendor/dashboard", icon: LayoutDashboard, mobilePriority: 1 },
        { id: "vendor-orders", label: "nav.orders", href: "/vendor/orders", icon: ShoppingBag, mobilePriority: 2, badge: "orders" },
        { id: "vendor-products", label: "nav.products", shortLabel: "nav.catalog", href: "/vendor/products", icon: Package, mobilePriority: 4 },
        { id: "vendor-clients", label: "nav.clients", href: "/vendor/clients", icon: Contact },
        { id: "vendor-inventory", label: "nav.inventory", href: "/vendor/inventory", icon: ClipboardList },
        // Automatic translation of the product content, and the seller's corrections (docs/CONTENT_TRANSLATIONS.md §6).
        { id: "vendor-translations", label: "nav.translations", href: "/vendor/translations", icon: Languages },
      ],
    },
    {
      id: "vendor-business",
      label: "nav.business",
      items: [
        { id: "vendor-statistics", label: "nav.statistics", href: "/vendor/statistics", icon: ChartColumn },
        // The tabs of a phone are those of the money mock-ups (V5): Accueil,
        // Commandes, Finances, Catalogue. Messages are kept, in the menu.
        { id: "vendor-wallet", label: "nav.finances", href: "/vendor/wallet", icon: Wallet, mobilePriority: 3 },
        { id: "vendor-marketing", label: "nav.marketing", href: "/vendor/marketing", icon: BadgePercent },
        // Achat groupé: the groups customers run on the seller's products, for every seller (the server scopes them).
        { id: "vendor-group-buys", label: "nav.groupBuys", href: "/vendor/group-buys", icon: Users },
        { id: "vendor-messages", label: "nav.messages", href: "/vendor/messages", icon: MessagesSquare, badge: "messages" },
        // SUGU Lanaya (maquette 4) : qui a présenté chaque boutique, invitations reçues.
        // Only to a seller linked to the programme (DEC-38); an invitation opens the page by its link.
        { id: "vendor-lanaya", label: "nav.lanaya", href: "/vendor/lanaya", icon: HeartHandshake, visible: sellerSeesLanaya },
      ],
    },
    {
      id: "vendor-sugubox",
      label: "nav.box",
      collapsible: true,
      items: [
        { id: "vendor-sugubox-overview", label: "nav.overview", href: "/vendor/sugubox", icon: Warehouse },
        { id: "vendor-sugubox-stock", label: "nav.myStock", href: "/vendor/sugubox/stock", icon: Boxes },
        { id: "vendor-sugubox-inbound", label: "nav.inbound", href: "/vendor/sugubox/inbound", icon: PackagePlus },
        { id: "vendor-sugubox-outbound", label: "nav.outbound", href: "/vendor/sugubox/outbound", icon: PackageMinus },
        { id: "vendor-sugubox-movements", label: "nav.movements", href: "/vendor/sugubox/movements", icon: ArrowLeftRight },
      ],
    },
    {
      id: "vendor-account",
      label: "nav.accountHelp",
      items: [
        { id: "vendor-settings", label: "nav.settings", href: "/vendor/settings", icon: Settings, inUserMenu: true },
        { id: "vendor-support", label: "nav.support", href: "/vendor/tickets", icon: Headset, inUserMenu: true },
        { id: "vendor-help", label: "nav.helpFaq", href: "/faq", icon: CircleHelp, inUserMenu: true, external: true },
      ],
    },
  ],
};

const agency: WorkspaceNavigation = {
  role: "agency",
  spaceLabel: "nav.spaces.agency",
  fallbackName: "nav.fallbackNames.agency",
  home: "/agency/dashboard",
  action: { label: "nav.newDelivery", href: "/agency/deliveries/new", icon: Plus },
  immersiveRoutes: [/^\/agency\/messages\/[^/]+$/],
  groups: [
    {
      id: "agency-operations",
      items: [
        { id: "agency-dashboard", label: "nav.dashboard", shortLabel: "nav.home", href: "/agency/dashboard", icon: LayoutDashboard, mobilePriority: 1 },
        { id: "agency-deliveries", label: "nav.deliveries", href: "/agency/deliveries", icon: Package, mobilePriority: 2 },
        { id: "agency-drivers", label: "nav.drivers", href: "/agency/drivers", icon: Users, mobilePriority: 4 },
      ],
    },
    {
      id: "agency-business",
      label: "nav.business",
      items: [
        // Shown to every agency account: the session carries no capability
        // that tells an owner from a manager. The API decides (403).
        // Third tab of a phone, as its mock-up draws it (V5).
        { id: "agency-earnings", label: "nav.finances", href: "/agency/earnings", icon: HandCoins, mobilePriority: 3 },
        // The cash on delivery the couriers hand over: the agency confirms or disputes it (owner or manager, the API decides).
        { id: "agency-cod-remittances", label: "nav.codRemittances", href: "/agency/cod-remittances", icon: Banknote },
        { id: "agency-statistics", label: "nav.statistics", href: "/agency/statistics", icon: ChartColumn },
        { id: "agency-messages", label: "nav.messages", href: "/agency/messages", icon: MessagesSquare },
      ],
    },
    {
      id: "agency-account",
      label: "nav.account",
      items: [
        { id: "agency-settings", label: "nav.settings", href: "/agency/settings", icon: Settings, inUserMenu: true },
      ],
    },
  ],
};

const courier: WorkspaceNavigation = {
  role: "courier",
  spaceLabel: "nav.spaces.courier",
  fallbackName: "nav.fallbackNames.courier",
  home: "/driver/dashboard",
  immersiveRoutes: [/^\/driver\/messages\/[^/]+$/],
  // The entries are those of the courier mock-ups. The four tabs of a phone
  // are those of the money mock-ups (V5), the later ones: Accueil, Missions,
  // Gains and Profil. Historique and Messages are kept, in the menu.
  groups: [
    {
      id: "courier-activity",
      items: [
        // Missions are for a courier who can work; the server refuses them
        // to the others, who land on their file instead.
        { id: "courier-dashboard", label: "nav.home", href: "/driver/dashboard", icon: House, mobilePriority: 1, visible: courierCanWork },
        { id: "courier-deliveries", label: "nav.missions", href: "/driver/deliveries", icon: ClipboardList, mobilePriority: 2, visible: courierCanWork },
        { id: "courier-file", label: "nav.myFile", shortLabel: "nav.file", href: COURIER_FILE_PATH, icon: FileText, mobilePriority: 1, visible: (user) => !courierCanWork(user) },
        { id: "courier-earnings", label: "nav.earnings", href: "/driver/earnings", icon: HandCoins, mobilePriority: 3 },
        { id: "courier-history", label: "nav.history", href: "/driver/history", icon: History },
        { id: "courier-profile", label: "nav.profile", href: "/driver/profile", icon: UserRound, mobilePriority: 4, inUserMenu: true },
      ],
    },
    {
      id: "courier-account",
      label: "nav.account",
      items: [
        { id: "courier-documents", label: "nav.documents", href: COURIER_FILE_PATH, icon: FileText, visible: courierCanWork },
        { id: "courier-messages", label: "nav.messages", href: "/driver/messages", icon: MessagesSquare, badge: "messages" },
        { id: "courier-settings", label: "nav.settings", href: "/driver/settings", icon: Settings, inUserMenu: true },
        { id: "courier-help", label: "nav.helpSupport", href: "/faq", icon: CircleHelp, inUserMenu: true, external: true },
      ],
    },
  ],
};

// The entries are those of the Lanabaga mock-ups (5 to 8). A candidate who
// is not admitted keeps their application, their documents and their
// compliance; the server refuses them everything else. No "Paramètres" entry:
// the account settings of a Lanabaga-only account do not exist yet (Lot 1).
const lanabaga: WorkspaceNavigation = {
  role: "lanabaga",
  spaceLabel: "nav.spaces.lanabaga",
  fallbackName: "nav.fallbackNames.lanabaga",
  home: "/lanabaga/dashboard",
  immersiveRoutes: [/^\/lanabaga\/messages\/[^/]+$/],
  groups: [
    {
      id: "lanabaga-network",
      items: [
        { id: "lanabaga-dashboard", label: "nav.dashboard", shortLabel: "nav.home", href: "/lanabaga/dashboard", icon: LayoutDashboard, mobilePriority: 1, visible: lanabagaCanWork },
        { id: "lanabaga-sellers", label: "nav.mySellers", shortLabel: "nav.sellers", href: "/lanabaga/sellers", icon: Store, mobilePriority: 2, visible: lanabagaCanWork },
        { id: "lanabaga-messages", label: "nav.messages", href: "/lanabaga/messages", icon: MessagesSquare, badge: "lanabaga-messages", visible: lanabagaCanWork },
        { id: "lanabaga-prospects", label: "nav.prospects", href: "/lanabaga/prospects", icon: UserPlus, mobilePriority: 3, visible: lanabagaCanWork },
        { id: "lanabaga-invitations", label: "nav.invitations", href: "/lanabaga/invitations", icon: Send, visible: lanabagaCanWork },
        { id: "lanabaga-orders", label: "nav.followedOrders", href: "/lanabaga/orders", icon: PackageSearch, visible: lanabagaCanWork },
      ],
    },
    {
      id: "lanabaga-file",
      label: "nav.myFile",
      items: [
        { id: "lanabaga-application", label: "nav.application", shortLabel: "nav.file", href: LANABAGA_FILE_PATH, icon: FileUser, mobilePriority: 4 },
        { id: "lanabaga-documents", label: "nav.documents", href: "/lanabaga/documents", icon: FolderOpen },
        { id: "lanabaga-compliance", label: "nav.compliance", href: "/lanabaga/compliance", icon: ShieldCheck },
      ],
    },
    {
      id: "lanabaga-help",
      label: "nav.help",
      items: [
        // A candidate needs SUGU too: their requests are open to every Lanabaga profile (DEC-35).
        { id: "lanabaga-support", label: "nav.myRequests", href: "/lanabaga/support", icon: LifeBuoy },
        { id: "lanabaga-help", label: "nav.helpFaq", href: "/faq", icon: CircleHelp, inUserMenu: true, external: true },
      ],
    },
  ],
};

export const WORKSPACES: Record<UserRole, WorkspaceNavigation> = { vendor, agency, courier, lanabaga };

/** Navigation of a role, or `null` for anything that is not a pro role. */
export function getWorkspace(role: unknown): WorkspaceNavigation | null {
  return typeof role === "string" && Object.hasOwn(WORKSPACES, role) ? WORKSPACES[role as UserRole] : null;
}

/** Groups as this user sees them; empty groups disappear. */
export function visibleGroups(workspace: WorkspaceNavigation, user?: User | null): NavGroup[] {
  return workspace.groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.visible || (user ? item.visible(user) : false)),
    }))
    .filter((group) => group.items.length > 0);
}

export function flattenItems(groups: NavGroup[]): NavItem[] {
  return groups.flatMap((group) => group.items);
}

function matches(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The single active entry for a pathname: the longest matching href, so
 * `/vendor/sugubox/stock` lights "Mon stock" and not "Vue d'ensemble" too.
 * Detail and edit pages light their list (`/vendor/orders/42` → Commandes).
 */
export function findActiveItem(groups: NavGroup[], pathname: string): NavItem | null {
  let best: NavItem | null = null;
  for (const item of flattenItems(groups)) {
    if (item.external || !matches(pathname, item.href)) continue;
    if (!best || item.href.length > best.href.length) best = item;
  }
  return best;
}

/** Phone tab bar: the ranked items, in rank order. */
export function mobileTabs(groups: NavGroup[]): NavItem[] {
  return flattenItems(groups)
    .filter((item) => item.mobilePriority !== undefined)
    .sort((a, b) => (a.mobilePriority ?? 0) - (b.mobilePriority ?? 0))
    .slice(0, MOBILE_TAB_COUNT);
}

/** Phone menu: every entry that is not a tab, grouping preserved. */
export function mobileMenuGroups(groups: NavGroup[]): NavGroup[] {
  const tabIds = new Set(mobileTabs(groups).map((item) => item.id));
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => !tabIds.has(item.id)) }))
    .filter((group) => group.items.length > 0);
}

export function userMenuItems(groups: NavGroup[]): NavItem[] {
  return flattenItems(groups).filter((item) => item.inUserMenu);
}

export function isImmersiveRoute(workspace: WorkspaceNavigation, pathname: string): boolean {
  return workspace.immersiveRoutes.some((pattern) => pattern.test(pathname));
}

export interface ShellContext {
  /** Section heading of the active entry, when it has one. */
  group: string | null;
  /** Label of the active entry. */
  page: string | null;
  /** Link back to the list when the pathname is a sub-page of the entry. */
  parentHref: string | null;
}

/** What the topbar says about the current location. */
export function shellContextFor(groups: NavGroup[], pathname: string): ShellContext {
  const active = findActiveItem(groups, pathname);
  if (!active) return { group: null, page: null, parentHref: null };
  const group = groups.find((candidate) => candidate.items.some((item) => item.id === active.id));
  return {
    group: group?.label ?? null,
    page: active.label,
    parentHref: pathname === active.href ? null : active.href,
  };
}

export interface SpaceSwitch {
  space: UserRole;
  label: string;
  href: string;
}

/** A translator of the `shell` namespace, as `useTranslations("shell")` returns it. */
export type ShellTranslate = (key: string) => string;

/**
 * Every label of this file is a key of the `shell` namespace
 * (`nav.*`): the shell translates the workspace once, at render.
 */
export function localizeWorkspace(workspace: WorkspaceNavigation, t: ShellTranslate): WorkspaceNavigation {
  return {
    ...workspace,
    spaceLabel: t(workspace.spaceLabel),
    fallbackName: t(workspace.fallbackName),
    action: workspace.action ? { ...workspace.action, label: t(workspace.action.label) } : undefined,
    groups: workspace.groups.map((group) => ({
      ...group,
      label: group.label ? t(group.label) : undefined,
      items: group.items.map((item) => ({ ...item, label: t(item.label), shortLabel: item.shortLabel ? t(item.shortLabel) : undefined })),
    })),
  };
}

/**
 * The other spaces of the session (ADR-03), for the user menu and the phone
 * menu. Switching is a plain navigation: the space is the one of the URL.
 */
export function otherSpaces(user: User | null | undefined, current: UserRole, t: ShellTranslate): SpaceSwitch[] {
  if (!user) return [];
  return (user.spaces ?? [user.role])
    .filter((space) => space !== current)
    .map((space) => ({ space, label: t(`nav.switchTo.${space}`), href: spaceHomePath(user, space) }));
}

/** Business name shown by the shell; never a made-up person. */
export function workspaceName(workspace: WorkspaceNavigation, user?: Pick<User, "business_name" | "name"> | null): string {
  // In the Lanabaga space the account acts as a person, not as its shop.
  if (workspace.role === "lanabaga") return user?.name || workspace.fallbackName;
  if (user?.business_name) return user.business_name;
  if (workspace.role === "courier" && user?.name) return user.name;
  return workspace.fallbackName;
}
