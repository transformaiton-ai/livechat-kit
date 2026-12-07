// Last updated: 2026-12-07 14:05 — Example coffee shop: events page (the booking happens in the chat).
export const metadata = { title: "Events · Bean & Bloom Coffee" };

export default function Events() {
  return (
    <>
      <h1>Classes and tastings</h1>
      <p className="lead">Small groups, after closing time, in the shop. Book a seat in the chat: it shows the next dates and how many seats are left.</p>
      <div className="cards">
        <div className="card"><h3>Latte art class <span className="price">£35</span></h3><p>Two hours on our espresso machines: steaming milk, hearts, tulips and rosettas. Up to 6 people. All milk and coffee included.</p></div>
        <div className="card"><h3>Cupping evening <span className="price">£20</span></h3><p>Taste six coffees side by side the way roasters do, and learn what makes each one different. Up to 10 people.</p></div>
      </div>
      <div className="btns"><button className="btn" data-livechat="event">See dates and book</button></div>
    </>
  );
}
