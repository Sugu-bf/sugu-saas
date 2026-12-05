import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { UNCERTAIN_OUTCOME_MESSAGE, describeFailureWith, isOutcomeUnknown } from "./failure";
import { changeLanded } from "./outcome";

const error = (status: number, method: string | undefined, code = `HTTP_${status}`) => new ApiError({ message: "x", status, code, method });

describe("a change without an answer (UAT-003, UAT-010, UAT-012)", () => {
  it.each([
    [0, "POST", "TIMEOUT"],
    [0, "PATCH", "NETWORK_ERROR"],
    [502, "POST", "HTTP_502"],
    [504, "PUT", "UPSTREAM_TIMEOUT"],
  ])("is uncertain: %s on a %s", (status, method, code) => {
    expect(isOutcomeUnknown(error(status, method, code))).toBe(true);
  });

  it.each([
    [0, "GET", "TIMEOUT"],
    [0, undefined, "TIMEOUT"],
    [422, "POST", "HTTP_422"],
    [500, "POST", "HTTP_500"],
  ])("is not: %s on a %s", (status, method, code) => {
    expect(isOutcomeUnknown(error(status, method, code))).toBe(false);
  });

  it("never says nothing was saved", () => {
    const failure = describeFailureWith(error(0, "POST", "TIMEOUT"), { network: "Rien n'a été enregistré." });
    expect(failure).toMatchObject({ kind: "network", uncertain: true, message: UNCERTAIN_OUTCOME_MESSAGE });
    expect(UNCERTAIN_OUTCOME_MESSAGE).toBe("La réponse du serveur tarde. L'opération a peut-être abouti : vérifiez avant de réessayer.");
  });

  it("keeps the business refusal of the server", () => {
    const failure = describeFailureWith(new ApiError({ message: "Ce livreur n'est pas disponible.", status: 422, code: "HTTP_422", method: "POST" }));
    expect(failure).toEqual({ kind: "validation", message: "Ce livreur n'est pas disponible.", fields: {} });
  });
});

describe("changeLanded", () => {
  afterEach(() => vi.useRealTimers());

  it("is true as soon as a read shows the change", async () => {
    const read = vi.fn().mockResolvedValue({ stage: "delivered" });
    await expect(changeLanded(read, (value: { stage: string }) => value.stage === "delivered")).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("reads again after a wait, and a failed read proves nothing", async () => {
    vi.useFakeTimers();
    const read = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ stage: "delivered" });
    const landed = changeLanded(read, (value: { stage: string }) => value.stage === "delivered", { delayMs: 2_000 });
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(landed).resolves.toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("is false when no read shows it", async () => {
    const read = vi.fn().mockResolvedValue({ stage: "arrived" });
    await expect(changeLanded(read, (value: { stage: string }) => value.stage === "delivered", { attempts: 3, delayMs: 0 })).resolves.toBe(false);
    expect(read).toHaveBeenCalledTimes(3);
  });
});
