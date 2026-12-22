import { AlertTriangle, Bot, CheckCircle2, Handshake, UserRound } from "lucide-react";
import { formatMoney } from "../utils/negotiationHelpers";

/**
 * Creative visual "Price Tug-of-War" meter showing how close Buyer and Seller
 * are to closing the deal, plus deadlock or agreement highlights.
 */
export default function TugOfWarMeter({
  buyerLabel = "Buyer",
  sellerLabel = "Seller",
  buyerOffer = null,
  sellerOffer = null,
  buyerFloor = null,
  sellerCeiling = null,
  agreedPrice = null,
  deadlocked = false,
}) {
  const bVal = buyerOffer != null ? Number(buyerOffer) : null;
  const sVal = sellerOffer != null ? Number(sellerOffer) : null;
  const isAgreed = agreedPrice != null || (bVal != null && sVal != null && bVal >= sVal);

  const nums = [bVal, sVal, buyerFloor, sellerCeiling, agreedPrice]
    .filter((v) => v != null && Number.isFinite(Number(v)))
    .map(Number);

  const minBound = nums.length ? Math.min(...nums) : 40000;
  const maxBound = nums.length ? Math.max(...nums) : 80000;
  const span = Math.max(1, maxBound - minBound);

  const buyerPct =
    isAgreed
      ? 50
      : bVal != null
        ? Math.max(10, Math.min(48, ((bVal - minBound) / span) * 100))
        : 18;
  const sellerPct =
    isAgreed
      ? 50
      : sVal != null
        ? Math.max(10, Math.min(48, ((maxBound - sVal) / span) * 100))
        : 18;

  const gap =
    isAgreed
      ? 0
      : bVal != null && sVal != null
        ? Math.max(0, sVal - bVal)
        : null;

  return (
    <div
      className={`ws-tug-card ${isAgreed ? "is-agreed" : deadlocked ? "is-deadlocked" : ""}`}
      aria-label="Live negotiation tug of war"
    >
      <div className="ws-tug-parties">
        <div className="ws-tug-side">
          <div className="ws-turn-avatar">
            <UserRound size={16} />
          </div>
          <div>
            <span>{buyerLabel}</span>
            <strong>{bVal != null ? formatMoney(bVal) : "Waiting…"}</strong>
          </div>
        </div>

        <div>
          {isAgreed ? (
            <span className="ws-badge success">
              <Handshake size={14} /> Deal Locked · {formatMoney(agreedPrice ?? bVal)}
            </span>
          ) : deadlocked ? (
            <span className="ws-badge danger">
              <AlertTriangle size={14} /> Stalled · Gap {gap != null ? formatMoney(gap) : "—"}
            </span>
          ) : (
            <span className="ws-badge primary">
              <CheckCircle2 size={14} /> {gap != null ? `Gap to Close: ${formatMoney(gap)}` : "Negotiating"}
            </span>
          )}
        </div>

        <div className="ws-tug-side" style={{ textAlign: "right" }}>
          <div>
            <span>{sellerLabel}</span>
            <strong>{sVal != null ? formatMoney(sVal) : "Waiting…"}</strong>
          </div>
          <div className="ws-turn-avatar" style={{ background: "#163b42", color: "#8be5dc", borderColor: "#28616a" }}>
            <Bot size={16} />
          </div>
        </div>
      </div>

      <div className="ws-tug-track">
        {isAgreed ? (
          <div className="ws-tug-agreed-fill" />
        ) : (
          <>
            <div className="ws-tug-fill-buyer" style={{ width: `${buyerPct}%` }} />
            <div className="ws-tug-fill-seller" style={{ width: `${sellerPct}%` }} />
          </>
        )}
      </div>
    </div>
  );
}
