import { EngineAction, GameState, getLegalActions } from "@/lib/poker/engine";

export interface ScriptedAction {
  type: "fold" | "check" | "call" | "raise";
  raiseTo?: number;
}

export type ScriptBook = Record<number, ScriptedAction[]>;
export type ScriptCursors = Record<number, number>;

export function defaultScriptBook(): ScriptBook {
  return {
    1: [{ type: "fold" }, { type: "check" }, { type: "check" }],
    2: [{ type: "call" }, { type: "check" }, { type: "call" }],
    3: [{ type: "check" }, { type: "check" }, { type: "check" }],
    4: [{ type: "call" }, { type: "raise", raiseTo: 80 }, { type: "check" }],
    5: [{ type: "call" }, { type: "call" }, { type: "check" }],
    6: [{ type: "fold" }, { type: "check" }, { type: "fold" }],
  };
}

function fallbackAction(state: GameState, seat: number): EngineAction {
  const legal = getLegalActions(state, seat);
  const byPriority = ["check", "call", "fold", "raise"] as const;
  for (const actionType of byPriority) {
    const candidate = legal.find((option) => option.type === actionType);
    if (!candidate) {
      continue;
    }
    if (candidate.type === "raise") {
      return { seat, type: "raise", raiseTo: candidate.minRaiseTo };
    }
    return { seat, type: candidate.type };
  }
  throw new Error("No legal fallback action available");
}

export function chooseScriptedAction(state: GameState, script: ScriptBook, cursors: ScriptCursors): EngineAction {
  if (state.toActSeat === null) {
    throw new Error("No seat to act");
  }

  const seat = state.toActSeat;
  const idx = cursors[seat] ?? 0;
  const planned = script[seat]?.[idx];
  cursors[seat] = idx + 1;

  if (!planned) {
    return fallbackAction(state, seat);
  }

  const legal = getLegalActions(state, seat);
  const legalMatch = legal.find((candidate) => candidate.type === planned.type);
  if (!legalMatch) {
    return fallbackAction(state, seat);
  }

  if (planned.type === "raise" && legalMatch.type === "raise") {
    const min = legalMatch.minRaiseTo ?? state.bigBlind;
    const max = legalMatch.maxRaiseTo ?? min;
    const requested = planned.raiseTo ?? min;
    return { seat, type: "raise", raiseTo: Math.max(min, Math.min(max, requested)) };
  }

  return { seat, type: planned.type };
}

export function chooseRandomLegalAction(state: GameState): EngineAction {
  if (state.toActSeat === null) {
    throw new Error("No seat to act");
  }

  const seat = state.toActSeat;
  const legal = getLegalActions(state, seat);
  if (legal.length === 0) {
    throw new Error(`No legal actions for seat ${seat}`);
  }

  const check = legal.find((option) => option.type === "check");
  const call = legal.find((option) => option.type === "call");
  const raise = legal.find((option) => option.type === "raise");
  const fold = legal.find((option) => option.type === "fold");

  const roll = Math.random();
  if (check && roll < 0.58) {
    return { seat, type: "check" };
  }
  if (call && roll < 0.72) {
    return { seat, type: "call" };
  }
  if (raise && roll < 0.9) {
    const min = raise.minRaiseTo ?? state.bigBlind;
    const max = raise.maxRaiseTo ?? min;
    const raiseTo = Math.floor(min + Math.random() * (max - min + 1));
    return { seat, type: "raise", raiseTo };
  }
  if (fold) {
    return { seat, type: "fold" };
  }
  if (call) {
    return { seat, type: "call" };
  }
  if (check) {
    return { seat, type: "check" };
  }

  const forced = legal[0];
  return forced.type === "raise" ? { seat, type: "raise", raiseTo: forced.minRaiseTo } : { seat, type: forced.type };
}

