import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { computeZopa, formatMoney } from "../utils/negotiationHelpers";

/**
 * Visualizes Buyer [target..max_budget] vs Seller [min_price..asking] ranges
 * and highlights the Zone of Possible Agreement (ZOPA) or infeasibility gap.
 */
export default function ZopaBar({
  buyerTarget,
  buyerMax,
  sellerMin,
  sellerAsking,
  latestBuyerOffer = null,
  latestSellerOffer = null,
  compromiseOffer = null,
}) {
  const zopa = computeZopa({ buyerTarget, buyerMax, sellerMin, sellerAsking });

  if (!zopa.valid) {
    return (
      <div className="ws-zopa-empty" role="status">
        <AlertTriangle size={16} />
        <span>
          Enter valid positive bounds (Buyer Target ≤ Max Budget, Seller Floor ≤ Asking Price) to preview the ZOPA range.
        </span>
      </div>
    );
  }

  const bt = Number(buyerTarget);
  const bm = Number(buyerMax);
  const sm = Number(sellerMin);
  const sa = Number(sellerAsking);

  const values = [bt, bm, sm, sa];
  if (latestBuyerOffer != null) values.push(Number(latestBuyerOffer));
  if (latestSellerOffer != null) values.push(Number(latestSellerOffer));
  if (compromiseOffer != null) values.push(Number(compromiseOffer));

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);
  const pad = span * 0.08;
  const domainMin = Math.max(0, minVal - pad);
  const domainSpan = Math.max(1, maxVal + pad - domainMin);

  const pct = (val) => `${Math.max(0, Math.min(100, ((val - domainMin) / domainSpan) * 100)).toFixed(2)}%`;
  const widthPct = (a, b) =>
    `${Math.max(1.5, Math.min(100, ((Math.abs(b - a)) / domainSpan) * 100)).toFixed(2)}%`;

  return (
    <div className="ws-zopa-card">
      <div className="ws-zopa-head">
        <div className="ws-zopa-status">
          {zopa.feasible ? (
            <span className="ws-badge success">
              <CheckCircle2 size={14} />
              ZOPA Feasible · {formatMoney(zopa.zopaLow)} – {formatMoney(zopa.zopaHigh)}
            </span>
          ) : (
            <span className="ws-badge danger">
              <AlertTriangle size={14} />
              No ZOPA Overlap · Gap {formatMoney(zopa.infeasibilityGap)}
            </span>
          )}
        </div>

        {zopa.feasible && zopa.midpoint != null && (
          <span className="ws-zopa-mid">
            <Sparkles size={13} /> Midpoint: <strong>{formatMoney(zopa.midpoint)}</strong>
          </span>
        )}
      </div>

      <div className="ws-zopa-tracks" aria-label="Price negotiation range visualization">
        <div className="ws-zopa-row">
          <span className="ws-zopa-label">Buyer range</span>
          <div className="ws-zopa-track">
            <div
              className="ws-zopa-bar buyer"
              style={{ left: pct(bt), width: widthPct(bt, bm) }}
              title={`Buyer: ${formatMoney(bt)} – ${formatMoney(bm)}`}
            />
            {latestBuyerOffer != null && (
              <span
                className="ws-zopa-marker buyer"
                style={{ left: pct(Number(latestBuyerOffer)) }}
                title={`Latest Buyer offer: ${formatMoney(latestBuyerOffer)}`}
              />
            )}
          </div>
          <span className="ws-zopa-values">
            {formatMoney(bt)} → {formatMoney(bm)}
          </span>
        </div>

        <div className="ws-zopa-row">
          <span className="ws-zopa-label">Seller range</span>
          <div className="ws-zopa-track">
            <div
              className="ws-zopa-bar seller"
              style={{ left: pct(sm), width: widthPct(sm, sa) }}
              title={`Seller: ${formatMoney(sm)} – ${formatMoney(sa)}`}
            />
            {latestSellerOffer != null && (
              <span
                className="ws-zopa-marker seller"
                style={{ left: pct(Number(latestSellerOffer)) }}
                title={`Latest Seller offer: ${formatMoney(latestSellerOffer)}`}
              />
            )}
          </div>
          <span className="ws-zopa-values">
            {formatMoney(sm)} → {formatMoney(sa)}
          </span>
        </div>

        <div className="ws-zopa-row">
          <span className="ws-zopa-label">Agreement zone</span>
          <div className="ws-zopa-track">
            {zopa.feasible ? (
              <div
                className="ws-zopa-bar overlap"
                style={{ left: pct(zopa.zopaLow), width: widthPct(zopa.zopaLow, zopa.zopaHigh) }}
                title={`ZOPA: ${formatMoney(zopa.zopaLow)} – ${formatMoney(zopa.zopaHigh)}`}
              />
            ) : (
              <div
                className="ws-zopa-bar conflict"
                style={{ left: pct(bm), width: widthPct(bm, sm) }}
                title={`Infeasibility gap: ${formatMoney(zopa.infeasibilityGap)}`}
              />
            )}
            {compromiseOffer != null && (
              <span
                className="ws-zopa-marker compromise"
                style={{ left: pct(Number(compromiseOffer)) }}
                title={`Suggested compromise: ${formatMoney(compromiseOffer)}`}
              />
            )}
          </div>
          <span className="ws-zopa-values">
            {zopa.feasible
              ? `${formatMoney(zopa.zopaWidth)} span`
              : `-${formatMoney(zopa.infeasibilityGap)} gap`}
          </span>
        </div>
      </div>
    </div>
  );
}
