import { ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function ScenarioCard({ title, description, category, icon, difficulty }) {
  const navigate = useNavigate();
  return (
    <article className="scenario-card">
      <div className="scenario-top">
        <div className="scenario-icon">{icon}</div>
        <span className="difficulty">{difficulty}</span>
      </div>
      <span className="category">{category}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      <button type="button" className="text-action" onClick={() => navigate("/scenarios")}>
        Explore scenario <ArrowUpRight size={16} />
      </button>
    </article>
  );
}
