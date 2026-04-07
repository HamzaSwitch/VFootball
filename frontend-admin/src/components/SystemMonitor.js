import React from 'react';

const SystemMonitor = ({ stats }) => {
  if (!stats || !stats.system) {
    return <div className="loading">Loading system stats...</div>;
  }

  const { system } = stats;
  const memory = system.memory || {};

  const formatUptime = (seconds) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  const formatBytes = (bytes) => {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };

  return (
    <div className="system-monitor">
      <h2>📊 System Status</h2>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Uptime</div>
          <div className="stat-value">{formatUptime(system.uptime || 0)}</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Total Requests</div>
          <div className="stat-value">{(system.requestCount || 0).toLocaleString()}</div>
        </div>

        <div className="stat-card error">
          <div className="stat-label">Errors</div>
          <div className="stat-value">{system.errorCount || 0}</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Memory (RSS)</div>
          <div className="stat-value">{formatBytes(memory.rss || 0)}</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Memory (Heap Used)</div>
          <div className="stat-value">{formatBytes(memory.heapUsed || 0)}</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Memory (Heap Total)</div>
          <div className="stat-value">{formatBytes(memory.heapTotal || 0)}</div>
        </div>
      </div>

      {stats.providers && (
        <div className="provider-summary">
          <h3>Provider Overview</h3>
          <div className="provider-stats">
            <div className="provider-stat">
              <span className="stat-number">{stats.providers.total}</span>
              <span className="stat-label">Total Providers</span>
            </div>
            <div className="provider-stat success">
              <span className="stat-number">{stats.providers.enabled}</span>
              <span className="stat-label">Enabled</span>
            </div>
            <div className="provider-stat">
              <span className="stat-number">{stats.providers.healthy}</span>
              <span className="stat-label">Healthy</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemMonitor;
