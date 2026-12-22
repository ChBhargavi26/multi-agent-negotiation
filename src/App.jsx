import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import MainLayout from "./layouts/MainLayout";

import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import ScenarioStudio from "./pages/ScenarioStudio";
import AgentConfiguration from "./pages/AgentConfiguration";
import AiSimulationStudio from "./pages/AiSimulationStudio";
import PracticeStudio from "./pages/PracticeStudio";
import DeadlockLab from "./pages/DeadlockLab";
import ResultsDashboard from "./pages/ResultsDashboard";

import "./index.css";
import "./App.css";

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="ws-auth-shell">
        <div className="ws-card" style={{ padding: "24px 30px", textAlign: "center" }}>
          Loading Pactora workspace…
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/scenarios" element={<ScenarioStudio />} />
        <Route path="/agents" element={<AgentConfiguration />} />
        <Route path="/ai-simulation" element={<AiSimulationStudio />} />
        <Route path="/practice" element={<PracticeStudio />} />
        <Route path="/deadlock" element={<DeadlockLab />} />
        <Route path="/results" element={<ResultsDashboard />} />
        <Route path="/simulation" element={<Navigate to="/ai-simulation" replace />} />
        <Route path="/arena" element={<Navigate to="/practice" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
