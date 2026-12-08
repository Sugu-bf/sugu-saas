import { useLocale, useTranslations } from "next-intl";
import { formatMoneyFromFrancs } from "@/design-system";
import { deliveryLabel, type DeliveryDetail } from "../deliveries/contract";
import { codMixteSummaryOf, paymentMethodLabel, paymentWords } from "../deliveries/payment";
import { paymentCodeOf } from "./delivery-bits";
import { formatLongDateTime } from "../format";

/**
 * The slip of a delivery, for the printer only ("Imprimer le bon"): who
 * sends, who receives, what is carried and what is left to collect, with
 * room for two signatures. Nothing here is on the screen.
 */
export function DeliverySlip({ delivery, agencyName }: { delivery: DeliveryDetail; agencyName: string | null }) {
  const t = useTranslations("agency.deliveryDetail.slip");
  const locale = useLocale();
  const cod = codMixteSummaryOf(delivery, locale);
  const address = [delivery.recipient.address, delivery.addressLine2, delivery.zone?.name, delivery.recipient.city].filter(Boolean).join(", ");
  const block = "rounded-control border border-black p-3";
  const label = "text-meta font-semibold uppercase";

  return (
    <article className="hidden text-black print:block" aria-hidden="true">
      <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-3">
        <div>
          <p className="text-page-title">{t("title")}</p>
          <p className="text-body">{agencyName ?? t("agencyFallback")}</p>
        </div>
        <div className="text-right">
          <p className="text-section-title tabular-nums">{deliveryLabel(delivery.reference, locale)}</p>
          <p className="text-body">{t("createdOn", { date: formatLongDateTime(delivery.createdAt, locale) })}</p>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <section className={block}>
          <p className={label}>{t("sender")}</p>
          <p className="mt-1 text-body font-semibold">{delivery.pickup?.name ?? t("notProvided")}</p>
          {delivery.pickup?.address && <p className="text-body">{delivery.pickup.address}</p>}
          {delivery.pickup?.phone && <p className="text-body tabular-nums">{delivery.pickup.phone}</p>}
        </section>
        <section className={block}>
          <p className={label}>{t("recipient")}</p>
          <p className="mt-1 text-body font-semibold">{delivery.recipient.name ?? t("notProvided")}</p>
          {address && <p className="text-body">{address}</p>}
          {delivery.recipient.phone && <p className="text-body tabular-nums">{delivery.recipient.phone}</p>}
          {delivery.directions && <p className="mt-1 text-body">{t("landmark", { text: delivery.directions })}</p>}
        </section>
      </div>

      <section className={`${block} mt-4`}>
        <p className={label}>{t("parcel")}</p>
        <p className="mt-1 text-body">
          {t("items", { count: delivery.itemsCount })}
          {delivery.items.length > 0 && ` : ${delivery.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}`}
        </p>
        <p className="text-body">{t("goodsValue", { amount: formatMoneyFromFrancs(delivery.goodsFrancs) })}</p>
        {delivery.instructions && <p className="mt-1 text-body">{t("instructions", { text: delivery.instructions })}</p>}
      </section>

      <section className={`${block} mt-4`}>
        <p className={label}>{t("payment")}</p>
        {cod ? (
          <>
            {cod.lines.map((line) => (
              <p key={line.label} className="mt-1 text-body">
                {t(line.paid ? "codLinePaid" : "codLineDue", { label: line.label, amount: formatMoneyFromFrancs(line.francs) })}
              </p>
            ))}
            <p className="mt-1 text-body font-semibold">{t("due", { amount: formatMoneyFromFrancs(cod.dueFrancs) })}</p>
          </>
        ) : (
          <>
            <p className="mt-1 text-body">{t("fee", { amount: formatMoneyFromFrancs(delivery.feeFrancs) })}</p>
            <p className="text-body">
              {t("order", { words: paymentWords(paymentCodeOf(delivery), locale) })}
              {paymentMethodLabel(delivery.paymentMethod, locale) ? ` (${paymentMethodLabel(delivery.paymentMethod, locale)})` : ""}
            </p>
          </>
        )}
      </section>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <section className={`${block} h-28`}>
          <p className={label}>{t("courier")}</p>
          <p className="mt-1 text-body">{delivery.courier?.name ?? t("unassigned")}</p>
        </section>
        <section className={`${block} h-28`}>
          <p className={label}>{t("receivedBy")}</p>
        </section>
      </div>
    </article>
  );
}
