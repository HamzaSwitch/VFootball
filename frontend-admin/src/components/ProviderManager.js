import React, { useState, useEffect } from 'react';
import { adminAPI } from '../api/backendApi';

const ProviderManager = ({ onUpdate }) => {
  const [providers, setProviders] = useState([]);
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    fetchProviders();
  }, []);

  const fetchProviders = async () => {
    try {
      const [providersRes, healthRes] = await Promise.all([
        adminAPI.getProviders(),
        adminAPI.checkHealth().catch(() => null)
      ]);

      setProviders(providersRes.data.providers || []);
      if (healthRes) {
        setHealthData(healthRes.data);
      }
    } catch (error) {
      console.error('Failed to fetch providers:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (providerId, currentStatus) => {
    try {
      await adminAPI.toggleProvider(providerId, !currentStatus);
      await fetchProviders();
      if (onUpdate) onUpdate();
    } catch (error) {
      alert(`Failed to toggle provider: ${error.response?.data?.error || error.message}`);
    }
  };

  const handleHealthCheck = async () => {
    setChecking(true);
    try {
      const response = await adminAPI.checkHealth();
      setHealthData(response.data);
      alert('Health check completed');
    } catch (error) {
      alert(`Health check failed: ${error.message}`);
    } finally {
      setChecking(false);
    }
  };

  const getProviderHealth = (providerId) => {
    if (!healthData || !healthData.results) return 'unknown';
    const result = healthData.results.find(r => r.providerId === providerId);
    return result ? result.status : 'unknown';
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'healthy': return '#22c55e';
      case 'unhealthy': return '#f59e0b';
      case 'error': return '#ef4444';
      default: return '#6b7280';
    }
  };

  if (loading) {
    return <div className="loading">Loading providers...</div>;
  }

  return (
    <div className="provider-manager">
      <div className="provider-header">
        <h2>📡 IPTV Provider Management</h2>
        <button onClick={handleHealthCheck} disabled={checking} className="btn-health">
          {checking ? '🔄 Checking...' : '🔍 Health Check'}
        </button>
      </div>

      <div className="providers-list">
        {providers.map((provider) => {
          const health = getProviderHealth(provider.id);

          return (
            <div key={provider.id} className="provider-card">
              <div className="provider-info">
                <div className="provider-name-row">
                  <h3>{provider.name}</h3>
                  <span
                    className="provider-status"
                    style={{ backgroundColor: getStatusColor(health) }}
                  >
                    {health}
                  </span>
                </div>
                <div className="provider-details">
                  <span>📌 Priority: {provider.priority}</span>
                  <span>🔧 Type: {provider.type}</span>
                  {provider.info?.expires && (
                    <span>⏰ Expires: {provider.info.expires}</span>
                  )}
                </div>
              </div>
              <div className="provider-actions">
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={provider.enabled}
                    onChange={() => handleToggle(provider.id, provider.enabled)}
                  />
                  <span className="toggle-slider"></span>
                </label>
                <span className="toggle-label">
                  {provider.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {providers.length === 0 && (
        <div className="empty-state">
          <p>No providers configured</p>
          <p className="hint">Add providers in providers.json</p>
        </div>
      )}
    </div>
  );
};

export default ProviderManager;
