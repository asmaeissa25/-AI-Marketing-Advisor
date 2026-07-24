import { BrowserRouter as Router, Routes, Route, NavLink } from 'react-router-dom';
import { Sparkles, LineChart, Lightbulb, Clock } from 'lucide-react';
import { DatasetProvider } from './context/DatasetContext';
import Advisor from './pages/Advisor';
import Performance from './pages/Performance';
import Visualisations from './pages/Visualisations';
import History from './pages/History';
import AdvisorChat from './components/AdvisorChat';

function App() {
  return (
    <DatasetProvider>
    <Router>
      <div className="app-container">
        {/* Sidebar */}
        <aside className="sidebar">
          <h1 style={{ fontSize: '1.4rem' }}>AI Marketing Advisor</h1>

          <nav>
            <NavLink to="/" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Sparkles size={20} />
              <span>Advisor</span>
            </NavLink>

            <NavLink to="/history" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Clock size={20} />
              <span>History</span>
            </NavLink>

            <NavLink to="/performance" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <LineChart size={20} />
              <span>Performance</span>
            </NavLink>

            <NavLink to="/visualisations" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Lightbulb size={20} />
              <span>Insights</span>
            </NavLink>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Advisor />} />
            <Route path="/history" element={<History />} />
            <Route path="/performance" element={<Performance />} />
            <Route path="/visualisations" element={<Visualisations />} />
          </Routes>
        </main>

        {/* Floating Chat Widget */}
        <AdvisorChat />
      </div>
    </Router>
    </DatasetProvider>
  );
}

export default App;
