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
      const grant = await record(decision, "begin");
      if (!grant.execute) throw new Error("Action was not granted");
      return {
        submission: decision.submission,
        async finish(verdict: Verdict) {
          const receipt = await record(decision, verdict);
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
