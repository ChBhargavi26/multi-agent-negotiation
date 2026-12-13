const statEmojis = {
  "Total Simulations": "📊",
  "Successful Agreements": "🤝",
  "Configured Agents": "🤖",
  "Avg. Duration": "⏱️",
};

export default function StatCard({ title, value, change, icon: Icon, color }) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <span className="stat-emoji-glyph" role="img" aria-label={title}>
          {statEmojis[title] || "✨"}
        </span>
      </div>
      <h2>{value}</h2>
      <p><span className="positive">{change}</span> sample dashboard metric</p>
    </article>
  );
}
