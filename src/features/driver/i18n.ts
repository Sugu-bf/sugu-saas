import { createTranslator, type useTranslations } from "next-intl";
import driver from "../../../messages/fr/driver.json";

/** The words of the courier space, in the language of the screen (`useTranslations("driver")`). */
export type DriverT = ReturnType<typeof useTranslations<"driver">>;

/**
 * The French reference, for what is sent to the server rather than shown:
 * the reason of a failure keeps the words the agency has always read.
 */
export const driverReference = createTranslator({ locale: "fr", messages: { driver }, namespace: "driver" }) as unknown as DriverT;
