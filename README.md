# PokerCoachAI
PokerCoachAI is a web app that lets users play Texas Hold'em hands against AI opponents, then receive street-by-street feedback, decision scoring, and coaching on how to improve.

## MVP Goal
Create a first-play experience where a user:
1. Presses `Play` with a starting stack of `1000`.
2. Plays a hand at a 6-max table (user + 5 AI opponents).
3. Sees results after the hand ends (fold/showdown).
4. Gets an overall rating plus per-street ratings:
   `excellent`, `good`, `okay`, `not bad`, `horrible`.
5. Reviews a playback/log and concrete improvement suggestions.

## Architecture (TypeScript-only)
Single Next.js app with server-authoritative poker logic and asynchronous coaching.

### 1) Client (Next.js UI)
- Poker table UI (6 seats, chips, action controls, pot, board, log).
- Hand replay modal and coaching summary modal after each hand.
- Live updates via WebSocket channel.

### 2) API + Realtime Layer (Next.js route handlers)
- Session start, action submission, hand state fetch.
- Emits canonical game state updates to connected clients.
- Rejects illegal client actions (server is source of truth).

### 3) Game Engine (server-only domain module)
- Deck/shuffle, blinds, betting order, side pots, showdown.
- State machine for streets: preflop -> flop -> turn -> river -> terminal.
- Legal action generator per player turn.

### 4) Bot Policy Engine (no per-action LLM calls)
- 5 policy profiles (TAG, LAG, Tight-Passive, Loose-Passive, Balanced).
- Chooses actions using:
  - hand strength buckets
  - position
  - stack-to-pot ratio
  - pot odds
  - style-specific aggression frequencies
- Controlled randomness so bots feel human but reproducible with a seed.

### 5) Coaching/Scoring Pipeline
- Runs when hand reaches terminal state.
- Rule-based scorer calculates per-street numeric scores.
- Maps numeric scores to labels (`excellent` ... `horrible`).
- Optional single LLM call at end for friendly wording and concise advice.

### 6) Storage (Postgres/Supabase)
- Users, sessions, hands, actions, bot profiles, scores, coaching notes.
- Keeps full action history for replay and later analytics.

## Why this is low cost
- No LLM usage for every betting decision.
- Only one coaching generation call at hand end (or fully rules-based at first).
- Single deployable app reduces infra complexity and ops cost.
- Deterministic engine + policy bots are cheap and fast.

## End-to-end Hand Pipeline
1. User starts table with stack `1000`.
2. Server creates `game_session` and `hand`.
3. Engine deals hole cards, posts blinds, sets active player.
4. Loop until hand terminal:
   - Current actor is user or bot.
   - Action validated by legal-action generator.
   - State transition applied, action persisted, update broadcast.
   - Street advances when betting round closes.
5. Hand ends by fold resolution or showdown.
6. Settlement updates stacks and marks hand complete.
7. Coaching job executes:
   - Computes per-street score + overall score.
   - Creates short rationale + improvement tips.
8. Client receives results payload and renders:
   - rating badges per street
   - overall grade
   - replay timeline
   - "how to improve" notes

## Suggested Project Structure
```txt
src/
  app/
    api/
      game/start/route.ts
      game/action/route.ts
      game/state/[handId]/route.ts
      coaching/[handId]/route.ts
    play/page.tsx
  components/
    table/PokerTable.tsx
    table/ActionControls.tsx
    review/HandReplay.tsx
    review/CoachingModal.tsx
  server/
    game/
      engine.ts
      state-machine.ts
      legal-actions.ts
      settle.ts
    bots/
      profiles.ts
      policy.ts
    scoring/
      score-hand.ts
      street-score.ts
      label-map.ts
      feedback.ts
    db/
      schema.ts
      queries.ts
    realtime/
      events.ts
      publisher.ts
```

## Data Model (MVP)
### `users`
- `id`, `email`, `created_at`

### `game_sessions`
- `id`, `user_id`, `starting_stack`, `created_at`, `status`

### `hands`
- `id`, `session_id`, `hand_number`, `button_seat`, `seed`, `status`, `winner_seat`, `ended_at`

### `hand_players`
- `id`, `hand_id`, `seat`, `is_user`, `style`, `stack_start`, `stack_end`, `hole_cards_masked`

### `hand_actions`
- `id`, `hand_id`, `street`, `actor_seat`, `action_type`, `amount`, `pot_before`, `pot_after`, `created_at`

### `hand_scores`
- `id`, `hand_id`, `overall_score`, `preflop_score`, `flop_score`, `turn_score`, `river_score`
- `overall_label`, `preflop_label`, `flop_label`, `turn_label`, `river_label`
- `summary_feedback`, `created_at`

## Scoring Rubric v1
- 4 street subscores, each `0-25`, overall `0-100`.
- Inputs by street:
  - position-aware opening/calling/folding choice
  - bet sizing quality vs pot/stack depth
  - aggression/passivity consistency with hand class
  - pot odds and implied odds awareness
  - avoidable leak penalties (overcalling, panic shoves, missed value)

Label mapping:
- `90-100`: `excellent`
- `75-89`: `good`
- `60-74`: `okay`
- `45-59`: `not bad`
- `<45`: `horrible`

## API Contract (MVP sketch)
### `POST /api/game/start`
- Input: `{ userId, startingStack?: number }`
- Output: `{ sessionId, handId, state }`

### `POST /api/game/action`
- Input: `{ handId, actorId, action, amount? }`
- Output: `{ state, accepted, error? }`

### `GET /api/game/state/:handId`
- Output: `{ state, actionLog, visibleCards }`

### `GET /api/coaching/:handId`
- Output: `{ overall, byStreet, tips, replay }`

## Delivery Plan (Execution order)
1. Build game state machine + legal action validator.
2. Add deterministic bot policies for 5 styles.
3. Persist hand/action logs.
4. Add scoring engine + label mapper.
5. Add replay payload builder.
6. Add coaching modal in UI.
7. Add optional end-of-hand LLM text polish.

## Definition of Done (MVP)
- User can complete full hands at a 6-max table with 1000 starting stack.
- 5 AI opponents act without LLM inference latency.
- End-of-hand report includes:
  - overall score and label
  - preflop/flop/turn/river labels
  - concise improvement guidance
- Replay/log is viewable from the UI.
