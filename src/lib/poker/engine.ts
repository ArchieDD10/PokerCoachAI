export type Street = "preflop" | "flop" | "turn" | "river" | "terminal";
export type CardSuit = "spade" | "heart" | "club" | "diamond" | "hidden";
export type ActionType = "fold" | "check" | "call" | "raise";

export interface Card {
  rank: string;
  suit: CardSuit;
}

export interface SeatState {
  seat: number;
  name: string;
  stack: number;
  committedStreet: number;
  committedHand: number;
  folded: boolean;
  allIn: boolean;
  status: string;
}

export interface EngineAction {
  seat: number;
  type: ActionType;
  raiseTo?: number;
}

export interface LegalAction {
  type: ActionType;
  callAmount?: number;
  minRaiseTo?: number;
  maxRaiseTo?: number;
}

export interface InvariantResult {
  ok: boolean;
  errors: string[];
}

export interface GameState {
  handId: number;
  street: Street;
  players: SeatState[];
  buttonSeat: number;
  smallBlind: number;
  bigBlind: number;
  currentBet: number;
  minRaiseTo: number;
  pot: number;
  pendingSeats: number[];
  toActSeat: number | null;
  board: Card[];
  actionLog: string[];
  initialTotalChips: number;
  isTerminal: boolean;
  winnerSeats: number[];
  terminalReason: "fold" | "showdown" | null;
}

export interface CreateHandOptions {
  names?: string[];
  startingStack?: number;
  buttonSeat?: number;
  smallBlind?: number;
  bigBlind?: number;
  seed?: number;
}

const DEFAULT_NAMES = ["Maya", "Rex", "Noor", "You", "Jules", "Kira"];
const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const SUITS: CardSuit[] = ["spade", "heart", "club", "diamond"];

function nextSeat(seat: number, seatCount: number): number {
  return seat % seatCount + 1;
}

function orderedSeatsFrom(startSeat: number, seatCount: number): number[] {
  const order: number[] = [];
  let seat = startSeat;
  for (let i = 0; i < seatCount; i += 1) {
    order.push(seat);
    seat = nextSeat(seat, seatCount);
  }
  return order;
}

function canAct(player: SeatState): boolean {
  return !player.folded && !player.allIn && player.stack > 0;
}

function isLiveInHand(player: SeatState): boolean {
  return !player.folded;
}

function getSeat(state: GameState, seat: number): SeatState {
  const player = state.players.find((p) => p.seat === seat);
  if (!player) {
    throw new Error(`Unknown seat ${seat}`);
  }
  return player;
}

function createRng(seed: number): () => number {
  let x = seed | 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  };
}

function buildDeck(seed: number): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }

  const rnd = createRng(seed);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function postForced(state: GameState, seat: number, amount: number, label: string): void {
  const player = getSeat(state, seat);
  const paid = Math.min(player.stack, amount);
  player.stack -= paid;
  player.committedStreet += paid;
  player.committedHand += paid;
  if (player.stack === 0) {
    player.allIn = true;
  }
  state.pot += paid;
  player.status = label;
}

function commitTo(state: GameState, seat: number, targetStreetCommit: number): number {
  const player = getSeat(state, seat);
  const needed = Math.max(0, targetStreetCommit - player.committedStreet);
  const paid = Math.min(needed, player.stack);
  player.stack -= paid;
  player.committedStreet += paid;
  player.committedHand += paid;
  state.pot += paid;
  if (player.stack === 0) {
    player.allIn = true;
  }
  return paid;
}

function preflopPending(state: GameState, bigBlindSeat: number): number[] {
  const order = orderedSeatsFrom(nextSeat(bigBlindSeat, state.players.length), state.players.length);
  return order.filter((seat) => canAct(getSeat(state, seat)));
}

function postflopPending(state: GameState): number[] {
  const first = nextSeat(state.buttonSeat, state.players.length);
  const order = orderedSeatsFrom(first, state.players.length);
  return order.filter((seat) => canAct(getSeat(state, seat)));
}

function actionOrderAfter(state: GameState, actingSeat: number): number[] {
  const first = nextSeat(actingSeat, state.players.length);
  return orderedSeatsFrom(first, state.players.length).filter((seat) => seat !== actingSeat);
}

function streetLabel(street: Exclude<Street, "terminal">): string {
  return street[0].toUpperCase() + street.slice(1);
}

function settleByFold(state: GameState): boolean {
  const live = state.players.filter((p) => isLiveInHand(p));
  if (live.length !== 1) {
    return false;
  }

  const winner = live[0];
  winner.stack += state.pot;
  winner.status = `Wins ${state.pot}`;
  state.actionLog.push(`${winner.name} wins ${state.pot} by fold`);
  state.pot = 0;
  state.isTerminal = true;
  state.street = "terminal";
  state.pendingSeats = [];
  state.toActSeat = null;
  state.winnerSeats = [winner.seat];
  state.terminalReason = "fold";
  return true;
}

function settleShowdown(state: GameState): void {
  const contenders = state.players.filter((p) => isLiveInHand(p));
  if (contenders.length === 0) {
    state.isTerminal = true;
    state.street = "terminal";
    state.pendingSeats = [];
    state.toActSeat = null;
    state.winnerSeats = [];
    state.terminalReason = "showdown";
    return;
  }

  const winner = contenders[Math.floor(Math.random() * contenders.length)];
  winner.stack += state.pot;
  winner.status = `Wins ${state.pot}`;
  state.actionLog.push(`${winner.name} wins showdown for ${state.pot}`);
  state.pot = 0;
  state.isTerminal = true;
  state.street = "terminal";
  state.pendingSeats = [];
  state.toActSeat = null;
  state.winnerSeats = [winner.seat];
  state.terminalReason = "showdown";
}

function advanceStreet(state: GameState): void {
  const nextStreet: Exclude<Street, "terminal"> =
    state.street === "preflop"
      ? "flop"
      : state.street === "flop"
        ? "turn"
        : state.street === "turn"
          ? "river"
          : "river";

  state.players.forEach((player) => {
    player.committedStreet = 0;
  });
  state.currentBet = 0;
  state.minRaiseTo = state.bigBlind;
  state.street = nextStreet;
  state.actionLog.push(`-- ${streetLabel(nextStreet)} --`);
  state.pendingSeats = postflopPending(state);
  state.toActSeat = state.pendingSeats[0] ?? null;

  if (state.pendingSeats.length === 0) {
    if (state.street === "river") {
      settleShowdown(state);
    } else {
      advanceStreet(state);
    }
  }
}

export function createHand(options: CreateHandOptions = {}): GameState {
  const names = options.names ?? DEFAULT_NAMES;
  const startingStack = options.startingStack ?? 1000;
  const smallBlind = options.smallBlind ?? 10;
  const bigBlind = options.bigBlind ?? 20;
  const buttonSeat = options.buttonSeat ?? 1;
  const seed = options.seed ?? Date.now();

  const players: SeatState[] = names.map((name, idx) => ({
    seat: idx + 1,
    name,
    stack: startingStack,
    committedStreet: 0,
    committedHand: 0,
    folded: false,
    allIn: false,
    status: "Waiting",
  }));

  const deck = buildDeck(seed);
  const board = deck.slice(0, 5);
  const handId = Math.floor(Math.random() * 100_000);

  const state: GameState = {
    handId,
    street: "preflop",
    players,
    buttonSeat,
    smallBlind,
    bigBlind,
    currentBet: 0,
    minRaiseTo: bigBlind * 2,
    pot: 0,
    pendingSeats: [],
    toActSeat: null,
    board,
    actionLog: [`Hand #${handId} started`],
    initialTotalChips: startingStack * players.length,
    isTerminal: false,
    winnerSeats: [],
    terminalReason: null,
  };

  const sbSeat = nextSeat(buttonSeat, players.length);
  const bbSeat = nextSeat(sbSeat, players.length);
  postForced(state, sbSeat, smallBlind, `SB ${smallBlind}`);
  postForced(state, bbSeat, bigBlind, `BB ${bigBlind}`);
  state.currentBet = bigBlind;
  state.minRaiseTo = bigBlind * 2;
  state.pendingSeats = preflopPending(state, bbSeat);
  state.toActSeat = state.pendingSeats[0] ?? null;

  if (state.toActSeat !== null) {
    getSeat(state, state.toActSeat).status = "To Act";
  }

  return state;
}

export function getLegalActions(state: GameState, seat: number | null = state.toActSeat): LegalAction[] {
  if (state.isTerminal || seat === null || seat !== state.toActSeat) {
    return [];
  }

  const player = getSeat(state, seat);
  if (!canAct(player)) {
    return [];
  }

  const actions: LegalAction[] = [];
  const toCall = Math.max(0, state.currentBet - player.committedStreet);

  if (toCall > 0) {
    actions.push({ type: "fold" });
    actions.push({ type: "call", callAmount: Math.min(toCall, player.stack) });

    if (player.stack > toCall) {
      const minRaiseTo = Math.max(state.minRaiseTo, state.currentBet + 1);
      const maxRaiseTo = player.committedStreet + player.stack;
      if (maxRaiseTo >= minRaiseTo) {
        actions.push({ type: "raise", minRaiseTo, maxRaiseTo });
      }
    }
    return actions;
  }

  actions.push({ type: "check" });
  if (player.stack > 0) {
    const minRaiseTo = state.currentBet === 0 ? state.bigBlind : state.minRaiseTo;
    const maxRaiseTo = player.committedStreet + player.stack;
    if (maxRaiseTo >= minRaiseTo) {
      actions.push({ type: "raise", minRaiseTo, maxRaiseTo });
    }
  }
  return actions;
}

export function applyAction(state: GameState, action: EngineAction): GameState {
  const next = cloneState(state);
  if (next.isTerminal || next.toActSeat === null) {
    return next;
  }

  if (action.seat !== next.toActSeat) {
    throw new Error(`Seat ${action.seat} acted out of turn (expected ${next.toActSeat})`);
  }

  const legal = getLegalActions(next, action.seat);
  if (!legal.some((candidate) => candidate.type === action.type)) {
    throw new Error(`Illegal action: ${action.type}`);
  }

  const player = getSeat(next, action.seat);
  const name = player.name;
  const toCall = Math.max(0, next.currentBet - player.committedStreet);

  if (action.type === "fold") {
    player.folded = true;
    player.status = "Folded";
    next.actionLog.push(`${name} folds`);
    next.pendingSeats = next.pendingSeats.filter((seat) => seat !== action.seat);
  }

  if (action.type === "check") {
    player.status = "Checked";
    next.actionLog.push(`${name} checks`);
    next.pendingSeats = next.pendingSeats.filter((seat) => seat !== action.seat);
  }

  if (action.type === "call") {
    const paid = commitTo(next, action.seat, next.currentBet);
    player.status = toCall > paid ? `Calls all-in ${paid}` : `Calls ${paid}`;
    next.actionLog.push(`${name} calls ${paid}`);
    next.pendingSeats = next.pendingSeats.filter((seat) => seat !== action.seat);
  }

  if (action.type === "raise") {
    const raiseRule = legal.find((candidate) => candidate.type === "raise");
    if (!raiseRule || raiseRule.minRaiseTo === undefined || raiseRule.maxRaiseTo === undefined) {
      throw new Error("Raise is not legal here");
    }

    const requested = action.raiseTo ?? raiseRule.minRaiseTo;
    const raiseTo = Math.max(raiseRule.minRaiseTo, Math.min(raiseRule.maxRaiseTo, requested));
    const previousBet = next.currentBet;
    commitTo(next, action.seat, raiseTo);

    if (player.committedStreet <= previousBet) {
      throw new Error("Raise did not exceed current bet");
    }

    next.currentBet = player.committedStreet;
    const raiseSize = next.currentBet - previousBet;
    const minIncrement = Math.max(raiseSize, next.bigBlind);
    next.minRaiseTo = next.currentBet + minIncrement;
    player.status = `Raised ${next.currentBet}`;
    next.actionLog.push(`${name} raises to ${next.currentBet}`);
    next.pendingSeats = actionOrderAfter(next, action.seat).filter((seat) => canAct(getSeat(next, seat)));
  }

  if (settleByFold(next)) {
    return next;
  }

  if (next.pendingSeats.length === 0) {
    if (next.street === "river") {
      settleShowdown(next);
    } else {
      advanceStreet(next);
    }
    return next;
  }

  next.toActSeat = next.pendingSeats[0] ?? null;
  if (next.toActSeat !== null) {
    getSeat(next, next.toActSeat).status = "To Act";
  }
  return next;
}

export function getVisibleBoard(state: GameState): Card[] {
  const visibleCount = state.street === "preflop" ? 0 : state.street === "flop" ? 3 : state.street === "turn" ? 4 : 5;
  return state.board.map((card, index) => (index < visibleCount ? card : { rank: "?", suit: "hidden" }));
}

export function checkInvariants(state: GameState): InvariantResult {
  const errors: string[] = [];
  const total = state.players.reduce((sum, player) => sum + player.stack, 0) + state.pot;
  if (total !== state.initialTotalChips) {
    errors.push(`Chip conservation failed. expected=${state.initialTotalChips} actual=${total}`);
  }

  state.players.forEach((player) => {
    if (player.stack < 0) {
      errors.push(`Negative stack at seat ${player.seat}`);
    }
    if (player.committedStreet < 0 || player.committedHand < 0) {
      errors.push(`Negative committed chips at seat ${player.seat}`);
    }
  });

  if (!state.isTerminal) {
    if (state.toActSeat === null) {
      errors.push("Non-terminal state has no toActSeat");
    }
    if (state.toActSeat !== null && state.pendingSeats[0] !== state.toActSeat) {
      errors.push("toActSeat is not first pending seat");
    }
    if (state.toActSeat !== null && getLegalActions(state, state.toActSeat).length === 0) {
      errors.push("toActSeat has no legal actions");
    }
  }

  if (state.isTerminal) {
    if (state.pendingSeats.length > 0) {
      errors.push("Terminal state still has pending seats");
    }
    if (state.pot !== 0) {
      errors.push("Terminal state should have zero pot after settlement");
    }
  }

  return { ok: errors.length === 0, errors };
}

