// Last updated: 2026-12-07 14:05 — Example coffee shop: home page.
import Link from "next/link";

export default function Home() {
  return (
    <>
      <h1>Small-batch coffee, roasted in Brighton.</h1>
      <p className="lead">Bean &amp; Bloom is a neighbourhood espresso bar and roastery on Market Lane. We roast twice a week, bake every morning, and run latte art classes and cupping evenings.</p>
      <div className="btns">
        <Link className="btn" href="/menu">See the menu</Link>
        <button className="btn alt" data-livechat="event">Book a class</button>
        <a className="btn alt" href="#chat">Ask us anything</a>
      </div>

      <h2>Our coffees</h2>
      <div className="cards">
        <div className="card"><h3>Bloom Blend</h3><p>Our house espresso: Brazilian and Colombian beans, chocolate and hazelnut. Used in every milk drink.</p></div>
        <div className="card"><h3>Ethiopia Yirgacheffe</h3><p>Washed, light roast. Jasmine, lemon and bergamot. Lovely as a pour-over.</p></div>
        <div className="card"><h3>Colombia Huila</h3><p>Medium roast. Red apple, caramel and a long sweet finish. Great for filter or cafetière.</p></div>
      </div>
      <p>All our beans are sold in 250 g bags in the shop, whole or ground to order.</p>

      <h2>Catering and private hire</h2>
      <p>We bring an espresso bar to offices, weddings and events, and the shop can be hired in the evenings for up to 30 guests.</p>
      <div className="btns"><button className="btn" data-livechat="meeting">Plan your event with us</button></div>
    </>
  );
}
