// Shows token usage for one negotiation. Pass the `usage` object returned by
// tracker.summary(): { total, by_turn, by_speaker, by_model }.
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");

const COLORS = { prompt: "#38bdf8", output: "#34d399", thinking: "#fbbf24" };

export default function TokenUsage({ usage }) {
  const box = {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 16,
    padding: 16,
    color: "inherit",
    fontSize: 14,
  };

  if (!usage || !usage.total) {
    return (
      <div style={box}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Token usage</div>
        <div style={{ opacity: 0.7 }}>Run a negotiation to see how many tokens it uses.</div>
      </div>
    );
  }

  if (!usage.total.calls) {
    return (
      <div style={box}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Token usage</div>
        <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1, marginBottom: 6 }}>0</div>
        <div style={{ opacity: 0.75, fontSize: 13 }}>
          0 Gemini calls · Offline / rule-based fallback was used for these turns.
        </div>
      </div>
    );
  }

  const t = usage.total;
  const parts = [
    ["Sent (prompt)", t.prompt_tokens, COLORS.prompt],
    ["Written (output)", t.output_tokens, COLORS.output],
    ["Thinking", t.thinking_tokens, COLORS.thinking],
  ];
  const sum = parts.reduce((a, p) => a + p[1], 0) || 1;
  const rows = usage.by_turn || [];
  const labelled = rows.some((r) => r.round !== null && r.round !== undefined);

  return (
    <div style={box}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>Token usage</div>
      <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1 }}>{fmt(t.total_tokens)}</div>
      <div style={{ opacity: 0.7, marginBottom: 10 }}>
        tokens in total · {fmt(t.calls)} Gemini {t.calls === 1 ? "call" : "calls"}
      </div>

      <div style={{ display: "flex", height: 10, borderRadius: 6, overflow: "hidden", background: "rgba(255,255,255,0.1)" }}>
        {parts.map(([label, value, color]) => (
          <div key={label} title={`${label}: ${fmt(value)}`} style={{ width: `${(value / sum) * 100}%`, background: color }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "8px 0 12px" }}>
        {parts.map(([label, value, color]) => (
          <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
            {label}: {fmt(value)}
          </span>
        ))}
      </div>

      {labelled ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", opacity: 0.7 }}>
                <th style={{ padding: "4px 6px" }}>Round</th>
                <th style={{ padding: "4px 6px" }}>Speaker</th>
                <th style={{ padding: "4px 6px", textAlign: "right" }}>Calls</th>
                <th style={{ padding: "4px 6px", textAlign: "right" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                  <td style={{ padding: "4px 6px" }}>{r.round ?? "-"}</td>
                  <td style={{ padding: "4px 6px", textTransform: "capitalize" }}>{r.speaker ?? "-"}</td>
                  <td style={{ padding: "4px 6px", textAlign: "right" }}>{fmt(r.calls)}</td>
                  <td style={{ padding: "4px 6px", textAlign: "right" }}>{fmt(r.total_tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ opacity: 0.6, fontSize: 12 }}>
          Per-turn rows appear once the orchestrator labels each turn with tracker.turn(round, speaker).
        </div>
      )}
    </div>
  );
}
