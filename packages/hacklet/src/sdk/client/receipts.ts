import type { Session } from "./session.js";

export type Verdict = "confirm" | "reject" | "unknown";
interface Decision {
  scope: string;
  key: string;
  desired: boolean;
  sequence: number;
  submission: string;
}
interface Receipt {
  id: string;
  state: "dispatching" | "confirmed" | "rejected" | "unknown" | "superseded";
  execute: boolean;
}

/** Only a committed, newly granted decision may run. No automatic replay. */
export function createActions(session: Session) {
  let sequence = 0;
  const record = (decision: Decision, transition: "begin" | "consume" | Verdict) =>
    session.request<Receipt>("action.record", { ...decision, transition });
  return {
    async begin(scope: string, key: string, desired: boolean) {
      if (!session.bound.features?.actionJournal) throw new Error("Update Hacklet to enable verified actions");
      const decision = { scope, key, desired, sequence: ++sequence, submission: crypto.randomUUID() };
      let grant: Receipt;
      try {
        grant = await record(decision, "begin");
      } catch (error) {
        // A reply may have been lost after commit. This caller has not run
        // any effects. Close only this submission, never reissue the grant.
        await record(decision, "reject").then(() => record(decision, "consume")).catch(() => {});
        throw error;
      }
      if (!grant.execute) throw new Error("Action was not granted");
      return {
        submission: decision.submission,
        async finish(verdict: Verdict) {
          const receipt = await record(decision, verdict).catch(async error => {
            // Only change a still-open grant. A terminal receipt is immutable.
            await record(decision, "unknown").catch(() => {});
            throw error;
          });
          return { state: receipt.state, consume: () => record(decision, "consume") };
        },
      };
    },
    async lookup(scope: string, key: string) {
      const result = await session.request<{ receipts: Array<Omit<Receipt, "execute"> & {
        submission: string; desired: boolean; sequence: number;
      }> }>("action.record", { scope, key, transition: "lookup", desired: false, sequence: 1, submission: "lookup" });
      return result.receipts.map(item => ({
        ...item,
        consume: () => record({ scope, key, desired: item.desired, sequence: item.sequence, submission: item.submission }, "consume"),
      }));
    },
  };
}
