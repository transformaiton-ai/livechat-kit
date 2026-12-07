// Last updated: 2026-12-07 14:05 — Example coffee shop: menu page.
export const metadata = { title: "Menu · Bean & Bloom Coffee" };

const drinks: [string, string][] = [
  ["Espresso", "£2.40"],
  ["Americano", "£2.90"],
  ["Flat white", "£3.30"],
  ["Cappuccino", "£3.40"],
  ["Latte", "£3.50"],
  ["Pour-over (single origin)", "£3.90"],
  ["Hot chocolate", "£3.60"],
  ["Chai latte", "£3.60"],
];
const food: [string, string][] = [
  ["Butter croissant", "£2.60"],
  ["Almond croissant", "£3.20"],
  ["Cardamom bun", "£3.00"],
  ["Banana bread (slice)", "£3.10"],
  ["Sourdough toast with jam", "£3.80"],
  ["Cheese and ham toastie", "£6.50"],
];

export default function Menu() {
  return (
    <>
      <h1>Menu</h1>
      <p className="lead">Oat, soy and almond milk are free of charge. Extra shot 60p. Decaf available for every coffee.</p>
      <h2>Drinks</h2>
      <table><tbody>{drinks.map(([n, p]) => <tr key={n}><td>{n}</td><td style={{ textAlign: "right" }}>{p}</td></tr>)}</tbody></table>
      <h2>Food</h2>
      <p>Baked every morning in our kitchen.</p>
      <table><tbody>{food.map(([n, p]) => <tr key={n}><td>{n}</td><td style={{ textAlign: "right" }}>{p}</td></tr>)}</tbody></table>
      <h2>Beans to take home</h2>
      <p>250 g bags: Bloom Blend £8.50, Colombia Huila £9.00, Ethiopia Yirgacheffe £10.50.</p>
    </>
  );
}
