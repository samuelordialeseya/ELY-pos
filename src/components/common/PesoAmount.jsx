// Price with a smaller peso sign and centavos, so the whole-peso figure reads first.
export default function PesoAmount({ amount, className = "" }) {
  const [pesos, centavos] = Math.abs(Number(amount) || 0).toFixed(2).split(".");
  return (
    <span className={`peso-amount ${className}`.trim()}>
      {Number(amount) < 0 && "-"}
      <span className="peso-sign">₱</span>
      {Number(pesos).toLocaleString("en-PH")}
      <span className="peso-cents">.{centavos}</span>
    </span>
  );
}
