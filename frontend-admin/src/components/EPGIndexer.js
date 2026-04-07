import React, { useState, useEffect } from 'react';
import { adminAPI } from '../api/backendApi';

const EPGIndexer = () => {
  const [status, setStatus] = useState(null);
  const [indexing, setIndexing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000); // Refresh every 5s
    return () => clearInterval(interval);
  }, []);

  const fetchStatus = async () => {
    try {
      const response = await adminAPI.getEPGStatus();
      setStatus(response.data.status);
    } catch (error) {
      console.error('Failed to fetch EPG status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartIndexing = async () => {
    if (!window.confirm('Start EPG indexing? This may take a while.')) return;

    setIndexing(true);
    try {
      const response = await adminAPI.indexEPG();
      alert('EPG indexing completed successfully');
      setStatus(response.data.stats);
    } catch (error) {
      alert(`EPG indexing failed: ${error.response?.data?.error || error.message}`);
    } finally {
      setIndexing(false);
      fetchStatus();
    }
  };

  if (loading) {
    return <div className="loading">Loading EPG status...</div>;
  }

  const formatDate = (timestamp) => {
    if (!timestamp) return 'Never';
    return new Date(timestamp).toLocaleString();
  };

  const isStale = () => {
    if (!status?.lastIndexed) return true;
    const ageHours = (Date.now() - status.lastIndexed) / (1000 * 60 * 60);
    return ageHours > 168; // 7 days
  };

  return (
    <div className="epg-indexer">
      <div className="epg-header">
        <h2>📺 EPG Channel Indexer</h2>
        <button
          onClick={handleStartIndexing}
          disabled={indexing}
          className="btn-index"
        >
          {indexing ? '🔄 Indexing...' : '▶️ Start Indexing'}
        </button>
      </div>

      {status && (
        <div className="epg-stats">
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Channels</div>
              <div className="stat-value">{status.totalChannels || 0}</div>
            </div>

            <div className="stat-card success">
              <div className="stat-label">With Streams</div>
              <div className="stat-value">{status.channelsWithStreams || 0}</div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Total Streams</div>
              <div className="stat-value">{status.totalStreams || 0}</div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Last Indexed</div>
              <div className="stat-value small">{formatDate(status.lastIndexed)}</div>
            </div>
          </div>

          {isStale() && (
            <div className="warning-banner">
              ⚠️ Index is stale (>7 days old). Consider re-indexing.
            </div>
          )}

          {status.progress && (
            <div className="progress-section">
              <h3>Indexing Progress</h3>
              <div className="progress-info">
                <p>Status: {status.progress.status}</p>
                <p>Processed: {status.progress.processed} / {status.progress.total}</p>
                <p>Channels Found: {status.progress.channelsFound}</p>
              </div>
            </div>
          )}

          {status.needsRefresh && (
            <div className="info-banner">
              💡 EPG index can be refreshed to get latest channel data
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EPGIndexer;
