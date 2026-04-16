const seats = [
  { id: 1, name: "Maya", chips: 1120, style: "TAG", status: "Waiting", dealer: false },
  { id: 2, name: "Rex", chips: 860, style: "LAG", status: "Raised 80", dealer: false },
  { id: 3, name: "Noor", chips: 1040, style: "Balanced", status: "Thinking...", dealer: true },
  { id: 4, name: "You", chips: 1000, style: "Learner", status: "Your turn", dealer: false, user: true },
  { id: 5, name: "Jules", chips: 980, style: "Tight Passive", status: "Called", dealer: false },
  { id: 6, name: "Kira", chips: 1020, style: "Loose Passive", status: "Folded", dealer: false },
];

const boardCards = [
  { rank: "A", suit: "spade" },
  { rank: "10", suit: "heart" },
  { rank: "8", suit: "club" },
  { rank: "4", suit: "diamond" },
  { rank: "?", suit: "hidden" },
];

const handLog = [
  "Preflop: Rex raises to 80 from CO",
  "You call from BTN",
  "Flop: Rex bets 90 into 190",
  "You call 90",
  "Turn card pending...",
];

export function PokerTable() {
  return (
    <div className="table-page">
      <header className="table-topbar">
        <div className="brand-block">
          <p className="eyebrow">PokerCoachAI</p>
          <h1>Friendly Practice Table</h1>
        </div>
        <div className="session-chip">
          <span>Bankroll</span>
          <strong>1,000</strong>
        </div>
      </header>

      <main className="table-layout">
        <section className="table-stage">
          <div className="table-shell">
            <div className="table-felt">
              {seats.map((seat, index) => (
                <article key={seat.id} className={`seat-card seat-${index + 1} ${seat.user ? "is-user" : ""}`}>
                  <div className="seat-main">
                    <div>
                      <h3>{seat.name}</h3>
                      <p>{seat.style}</p>
                    </div>
                    {seat.dealer ? <span className="dealer-chip">D</span> : null}
                  </div>
                  <p className="seat-status">{seat.status}</p>
                  <p className="seat-chips">{seat.chips} chips</p>
                </article>
              ))}

              <div className="board-area">
                <p className="street-label">Flop</p>
                <div className="cards-row">
                  {boardCards.map((card, idx) => (
                    <div key={idx} className={`board-card ${card.suit}`}>
                      <span>{card.rank}</span>
                    </div>
                  ))}
                </div>
                <p className="pot-chip">Pot: 370</p>
              </div>
            </div>
          </div>
        </section>

        <aside className="control-panel">
          <section className="panel-block action-block">
            <h2>Action</h2>
            <p className="panel-note">Choose your move for this street.</p>
            <div className="action-row">
              <button className="btn fold">Fold</button>
              <button className="btn call">Call 90</button>
              <button className="btn raise">Raise</button>
            </div>
            <label htmlFor="raise" className="raise-label">
              Raise Size: <strong>220</strong>
            </label>
            <input id="raise" type="range" min={100} max={600} defaultValue={220} />
          </section>

          <section className="panel-block">
            <h2>Hand Timeline</h2>
            <ul className="log-list">
              {handLog.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          </section>

          <section className="panel-block coach-preview">
            <h2>Coach Snapshot</h2>
            <p>
              You defended preflop correctly in position. On flop, consider raising some top-pair combos to deny equity
              versus aggressive ranges.
            </p>
          </section>
        </aside>
      </main>
    </div>
  );
}

