import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { adminAPI } from '../api/backendApi';
import ProviderManager from './ProviderManager';
import SystemMonitor from './SystemMonitor';
import EPGIndexer from './EPGIndexer';
import '../styles/Dashboard.css';

const Dashboard = () => {
  const [activeTab, setActiveTab] = useState('system');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { logout } = useAuth();

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchStats = async () => {
    try {
      const response = await adminAPI.getSystemStats();
      setStats(response.data);
      setError('');
    } catch (err) {
      console.error('Failed to fetch stats:', err);
      setError('Failed to load system stats');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (action, actionName) => {
    if (!window.confirm(`Are you sure you want to ${actionName}?`)) return;

    try {
      await action();
      alert(`${actionName} completed successfully`);
      fetchStats();
    } catch (err) {
      alert(`${actionName} failed: ${err.response?.data?.error || err.message}`);
    }
  };

  if (loading) {
    return (
      <div className="dashboard-loading">
        <div className="loading-spinner"></div>
        <p>Loading Backend Admin...</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="header-content">
          <h1>⚙️ VFootball Backend Admin</h1>
          <div className="header-actions">
            <button onClick={fetchStats} className="btn-refresh">
              🔄 Refresh
            </button>
            <button onClick={logout} className="btn-logout">
              🚪 Logout
            </button>
          </div>
        </div>
        <div className="header-tabs">
          <button
            className={`tab ${activeTab === 'system' ? 'active' : ''}`}
            onClick={() => setActiveTab('system')}
          >
            📊 System
          </button>
          <button
            className={`tab ${activeTab === 'providers' ? 'active' : ''}`}
            onClick={() => setActiveTab('providers')}
          >
            📡 Providers
          </button>
          <button
            className={`tab ${activeTab === 'epg' ? 'active' : ''}`}
            onClick={() => setActiveTab('epg')}
          >
            📺 EPG Indexer
          </button>
          <button
            className={`tab ${activeTab === 'actions' ? 'active' : ''}`}
            onClick={() => setActiveTab('actions')}
          >
            ⚡ Actions
          </button>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="dashboard-content">
        {activeTab === 'system' && <SystemMonitor stats={stats} />}
        {activeTab === 'providers' && <ProviderManager onUpdate={fetchStats} />}
        {activeTab === 'epg' && <EPGIndexer />}
        {activeTab === 'actions' && (
          <div className="actions-panel">
            <h2>Quick Actions</h2>
            <div className="action-grid">
              <button
                className="action-card"
                onClick={() => handleAction(adminAPI.clearCache, 'clear cache')}
              >
                <span className="action-icon">🗑️</span>
                <span className="action-title">Clear Cache</span>
                <span className="action-desc">Clear all cached data</span>
              </button>

              <button
                className="action-card"
                onClick={() => handleAction(adminAPI.refreshMatches, 'refresh matches')}
              >
                <span className="action-icon">⚽</span>
                <span className="action-title">Refresh Matches</span>
                <span className="action-desc">Force fetch latest matches</span>
              </button>

              <button
                className="action-card"
                onClick={() => handleAction(adminAPI.stopAllStreams, 'stop all streams')}
              >
                <span className="action-icon">🛑</span>
                <span className="action-title">Stop All Streams</span>
                <span className="action-desc">Stop all active restreams</span>
              </button>

              <button
                className="action-card danger"
                onClick={() => handleAction(adminAPI.restart, 'restart backend')}
              >
                <span className="action-icon">🔄</span>
                <span className="action-title">Restart Backend</span>
                <span className="action-desc">Restart the backend server</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
