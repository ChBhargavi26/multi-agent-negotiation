import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table2, TrendingUp } from "lucide-react";
import { formatMoney } from "../utils/negotiationHelpers";

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="ws-chart-tooltip">
      <strong>{label}</strong>
      {row?.buyer != null && (
        <div className="ws-tt-row buyer">
          <span>Buyer offer:</span>
          <strong>{formatMoney(row.buyer)}</strong>
        </div>
      )}
      {row?.seller != null && (
        <div className="ws-tt-row seller">
          <span>Seller ask:</span>
          <strong>{formatMoney(row.seller)}</strong>
        </div>
      )}
      {row?.gap != null && (
        <div className="ws-tt-row gap">
          <span>Spread gap:</span>
          <strong>{formatMoney(row.gap)}</strong>
        </div>
      )}
    </div>
  );
}

/**
 * Plots Buyer and Seller offer trajectories across rounds with optional ZOPA band
 * and compromise reference line, paired with an accessible semantic data table.
 */
export default function OfferConvergenceChart({
  data = [],
  zopaLow = null,
  zopaHigh = null,
  compromiseOffer = null,
  deadlockRound = null,
  title = "Offer Convergence Trajectory",
  subtitle = "Round-by-round Buyer vs Seller price trajectory",
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <section className="ws-card">
      <div className="ws-card-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>

        <div className="ws-head-actions">
          <button
            type="button"
            className="ws-btn subtle"
            aria-pressed={showTable}
            onClick={() => setShowTable((prev) => !prev)}
          >
            <Table2 size={14} />
            {showTable ? "Chart view" : "Data table"}
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="ws-empty-state">
          <TrendingUp size={22} />
          <p>Run or add negotiation rounds to visualize price convergence.</p>
        </div>
      ) : showTable ? (
        <div className="ws-table-wrap">
          <table className="ws-table">
            <caption>Round-by-round negotiation offers and spread gap</caption>
            <thead>
              <tr>
                <th scope="col">Round</th>
                <th scope="col">Buyer Offer</th>
                <th scope="col">Seller Ask</th>
                <th scope="col">Spread Gap</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.round}>
                  <th scope="row">Round {row.round}</th>
                  <td>{row.buyer != null ? formatMoney(row.buyer) : "—"}</td>
                  <td>{row.seller != null ? formatMoney(row.seller) : "—"}</td>
                  <td>{row.gap != null ? formatMoney(row.gap) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <figure className="ws-chart-figure">
          <div className="ws-chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data} margin={{ top: 12, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="rgba(160, 166, 207, 0.12)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="#9299c4"
                  tick={{ fill: "#9299c4", fontSize: 12 }}
                />
                <YAxis
                  stroke="#9299c4"
                  tick={{ fill: "#9299c4", fontSize: 11 }}
                  width={72}
                  domain={["auto", "auto"]}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip content={<ChartTooltip />} />

                {zopaLow != null && zopaHigh != null && zopaHigh >= zopaLow && (
                  <ReferenceArea
                    y1={zopaLow}
                    y2={zopaHigh}
                    fill="#2dd4a7"
                    fillOpacity={0.09}
                    stroke="#2dd4a7"
                    strokeOpacity={0.3}
                    strokeDasharray="4 4"
                  />
                )}

                {compromiseOffer != null && (
                  <ReferenceLine
                    y={compromiseOffer}
                    stroke="#ffc247"
                    strokeDasharray="5 4"
                    label={{
                      value: `Compromise ${formatMoney(compromiseOffer)}`,
                      fill: "#ffc247",
                      fontSize: 11,
                      position: "insideTopRight",
                    }}
                  />
                )}

                {deadlockRound != null && (
                  <ReferenceLine
                    x={`R${deadlockRound}`}
                    stroke="#ff6b81"
                    strokeDasharray="4 4"
                    label={{
                      value: `Deadlock R${deadlockRound}`,
                      fill: "#ff9ba9",
                      fontSize: 11,
                      position: "insideTopLeft",
                    }}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey="buyer"
                  name="Buyer Offer"
                  stroke="#7c6cff"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#7c6cff" }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="seller"
                  name="Seller Ask"
                  stroke="#2dd4a7"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#2dd4a7" }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="ws-chart-legend">
            <span><i className="dot buyer" /> Buyer offer</span>
            <span><i className="dot seller" /> Seller ask</span>
            {zopaLow != null && zopaHigh != null && (
              <span><i className="dot zopa" /> ZOPA ({formatMoney(zopaLow)}–{formatMoney(zopaHigh)})</span>
            )}
            {compromiseOffer != null && (
              <span><i className="dot compromise" /> Proposed compromise</span>
            )}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
