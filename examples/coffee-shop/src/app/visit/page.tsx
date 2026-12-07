// Last updated: 2026-12-07 14:05 — Example coffee shop: visit page.
export const metadata = { title: "Visit us · Bean & Bloom Coffee" };

export default function Visit() {
  return (
    <>
      <h1>Visit us</h1>
      <p className="lead">14 Market Lane, Brighton BN1 1AA. Five minutes’ walk from Brighton station, next to the flower market.</p>
      <h2>Opening hours</h2>
      <table>
        <tbody>
          <tr><td>Monday to Friday</td><td>7:00 to 18:00</td></tr>
          <tr><td>Saturday</td><td>8:00 to 17:00</td></tr>
          <tr><td>Sunday</td><td>9:00 to 15:00</td></tr>
        </tbody>
      </table>
      <h2>Good to know</h2>
      <p>We have 24 seats inside and 8 on the terrace. We don’t take table reservations: just come in.</p>
      <p>Phone 01273 555 014 or email hello@beanandbloom.example.</p>
    </>
  );
}
