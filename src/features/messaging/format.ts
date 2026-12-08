import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE, intlLocale } from "@/i18n/locales";
import type { Conversation, LastActive, Message, Presence, Profile } from "./contract";
import { messagingText } from "./i18n";

// ============================================================
// Words and dates of messaging. Every date is shown in the reader's
// own time zone; `now` is a parameter so that a test can fix it, and the
// locale of the screen comes last (French by default).
// ============================================================

// Formatters per locale and shape, built once: a thread prints many dates.
const formatters = new Map<string, Intl.DateTimeFormat>();

const SHAPES = {
  time: { hour: "2-digit", minute: "2-digit" },
  shortDay: { day: "numeric", month: "short" },
  shortDayYear: { day: "numeric", month: "short", year: "numeric" },
  longDay: { weekday: "long", day: "numeric", month: "long" },
  longDayYear: { day: "numeric", month: "long", year: "numeric" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

function dateFormat(locale: string, shape: keyof typeof SHAPES): Intl.DateTimeFormat {
  const key = `${locale}|${shape}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(intlLocale(locale), SHAPES[shape]);
    formatters.set(key, formatter);
  }
  return formatter;
}

function dateOf(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const daysBetween = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

export const formatClock = (iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string => {
  const date = dateOf(iso);
  return date ? dateFormat(locale, "time").format(date) : "";
};

/** Date of a list row: the time today, « Hier », then the day. */
export function formatListDate(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const date = dateOf(iso);
  if (!date) return "";
  const days = daysBetween(date, now);
  if (days <= 0) return dateFormat(locale, "time").format(date);
  if (days === 1) return messagingText(locale)("format.yesterday");
  return dateFormat(locale, date.getFullYear() === now.getFullYear() ? "shortDay" : "shortDayYear").format(date);
}

/** Heading of a day in a thread. */
export function formatDayHeading(iso: string, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const date = dateOf(iso);
  if (!date) return "";
  const days = daysBetween(date, now);
  if (days <= 0) return messagingText(locale)("format.today");
  if (days === 1) return messagingText(locale)("format.yesterday");
  const text = dateFormat(locale, date.getFullYear() === now.getFullYear() ? "longDay" : "longDayYear").format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const dayKey = (iso: string): string => {
  const date = dateOf(iso);
  return date ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` : iso;
};

export function formatFullDate(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  const date = dateOf(iso);
  return date
    ? messagingText(locale)("format.dateAtTime", { date: dateFormat(locale, "shortDayYear").format(date), time: dateFormat(locale, "time").format(date) })
    : "";
}

/** « Il y a 2 h », then the day. */
export function formatSince(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const date = dateOf(iso);
  if (!date) return "";
  const t = messagingText(locale);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return t("format.justNow");
  if (minutes < 60) return t("format.minutesAgo", { count: minutes });
  if (minutes < 24 * 60 && daysBetween(date, now) <= 0) return t("format.hoursAgo", { count: Math.floor(minutes / 60) });
  return formatListDate(iso, now, locale);
}

export function formatFileSize(bytes: number, locale: string = DEFAULT_LOCALE): string {
  const t = messagingText(locale);
  if (bytes < 1024) return t("format.bytes", { size: formatNumber(bytes, { locale }) });
  if (bytes < 1024 * 1024) return t("format.kilobytes", { size: formatNumber(Math.round(bytes / 1024), { locale }) });
  return t("format.megabytes", { size: formatNumber(bytes / (1024 * 1024), { locale }, { maximumFractionDigits: 1 }) });
}

const peerWord = (type: Conversation["peer"]["type"], locale: string): string => messagingText(locale)(`peers.${type}`);

/** What a conversation is called in a list and at the top of a thread. */
export function titleOf(conversation: Conversation, profile: Profile, locale: string = DEFAULT_LOCALE): string {
  const word = peerWord(conversation.peer.type, locale);
  if (profile === "vendor") return conversation.peer.type === "courier" || conversation.peer.type === "lanabaga" ? `${word} · ${conversation.peer.name}` : conversation.peer.name;
  // A courier and an agency think in deliveries: the order number names the exchange.
  if (conversation.orderNumber) return profile === "agency" ? conversation.orderNumber : `${word} – ${conversation.orderNumber}`;
  return conversation.peer.name;
}

/** Title of an open thread: the agency reads « Client – SU-… » too. */
export function threadTitleOf(conversation: Conversation, profile: Profile, locale: string = DEFAULT_LOCALE): string {
  if (profile === "agency" && conversation.orderNumber) return `${peerWord(conversation.peer.type, locale)} – ${conversation.orderNumber}`;
  return titleOf(conversation, profile, locale);
}

/** Second line of an agency row: who the courier talks to, and which courier. */
export function agencyRowDetail(conversation: Conversation, locale: string = DEFAULT_LOCALE): string {
  const word = peerWord(conversation.peer.type, locale);
  return conversation.courier ? `${word} · ${conversation.courier.name}` : `${word} · ${conversation.peer.name}`;
}

/** Preview of the last message, as a list row shows it. */
export function previewOf(conversation: Conversation, profile: Profile, locale: string = DEFAULT_LOCALE): { text: string; kind: "text" | "image" | "file" | "product" | "none" } {
  const t = messagingText(locale);
  const last = conversation.lastMessage;
  if (!last) return { text: t("preview.none"), kind: "none" };
  if (last.hidden) return { text: t("preview.hidden"), kind: "none" };

  const mine = profile === "vendor" ? last.senderType === "seller" : profile === "courier" ? last.senderType === "courier" : profile === "lanabaga" ? last.senderType === "lanabaga" : false;
  const own = (text: string) => (mine ? t("preview.mine", { text }) : text);

  if (last.type === "product_card") return { text: own(last.body || t("preview.product")), kind: "product" };
  if (last.body.trim() !== "") return { text: own(last.body), kind: "text" };
  if (last.attachmentKind === "image") return { text: own(t("preview.photo")), kind: "image" };
  if (last.attachmentKind === "file") return { text: own(t("preview.attachment")), kind: "file" };
  return { text: t("preview.message"), kind: "text" };
}

const LAST_ACTIVE: Record<LastActive, "online" | "recently" | "today" | "offline"> = {
  now: "online",
  recently: "recently",
  today: "today",
  long_ago: "offline",
  never: "offline",
};

/**
 * Presence as Laravel knows it: someone is "online" when one of their
 * requests reached the server in the last five minutes. Said as such, and
 * said nothing at all when the server did not answer.
 */
export function presenceLabel(presence: Presence | null | undefined, locale: string = DEFAULT_LOCALE): { text: string; online: boolean } | null {
  if (!presence) return null;
  const t = messagingText(locale);
  return presence.online ? { text: t("presence.online"), online: true } : { text: t(`presence.${LAST_ACTIVE[presence.lastActive]}`), online: false };
}

/** Why nothing can be written, when the server says so. */
export function closedNotice(conversation: Conversation, locale: string = DEFAULT_LOCALE): string | null {
  if (conversation.can.send) return null;
  const t = messagingText(locale);
  if (conversation.status === "closed") return t("notice.closed");
  if (conversation.status === "blocked") return t("notice.blocked");
  return t("notice.cannotWrite");
}

/** Who wrote a message, for a screen reader and for the agency, which reads both sides. */
export function senderLabel(message: Message, locale: string = DEFAULT_LOCALE): string {
  if (message.senderType === "system") return messagingText(locale)("system");
  return message.senderName;
}
