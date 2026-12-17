
import { BrowserRouter, Routes, Route } from "react-router-dom";

import MainLayout from "./layouts/MainLayout";

import Dashboard from "./pages/Dashboard";
import ScenarioStudio from "./pages/ScenarioStudio";
import AgentConfiguration from "./pages/AgentConfiguration";
import SimulationMode from "./pages/SimulationMode";
import AiSimulationStudio from "./pages/AiSimulationStudio";
import PracticeStudio from "./pages/PracticeStudio";
import DeadlockLab from "./pages/DeadlockLab";
import NegotiationArena from "./pages/NegotiationArena";
import ResultsDashboard from "./pages/ResultsDashboard";
import StrategyComparison from "./pages/StrategyComparison";
import LearningCenter from "./pages/LearningCenter";

import "./index.css";
import "./App.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>

          {/* Dashboard */}
          <Route
            path="/"
            element={<Dashboard />}
          />

          {/* Scenario Studio */}
          <Route
            path="/scenarios"
            element={<ScenarioStudio />}
          />

          {/* Agent Configuration */}
          <Route
            path="/agents"
            element={<AgentConfiguration />}
          />

          {/* Simulation Mode */}
          <Route
            path="/simulation"
            element={<SimulationMode />}
          />

          {/* AI vs AI Studio */}
          <Route
            path="/ai-simulation"
            element={<AiSimulationStudio />}
          />

          {/* Practice Mode */}
          <Route
            path="/practice"
            element={<PracticeStudio />}
          />

          {/* Deadlock Detection Lab */}
          <Route
            path="/deadlock"
            element={<DeadlockLab />}
          />

          {/* Negotiation Arena */}
          <Route
            path="/arena"
            element={<NegotiationArena />}
          />

          {/* Results Dashboard */}
          <Route
            path="/results"
            element={<ResultsDashboard />}
          />

          {/* Strategy Comparison */}
          <Route
            path="/comparison"
            element={<StrategyComparison />}
          />

          {/* Learning Center */}
          <Route
            path="/learning"
            element={<LearningCenter />}
          />

        </Route>
      </Routes>
    </BrowserRouter>
  );
}
