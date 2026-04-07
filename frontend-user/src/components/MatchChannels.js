import React, { useState } from 'react';
import { Play, Tv, Filter, Globe } from 'lucide-react';

const MatchChannels = ({ matchStreams }) => {
  const [selectedQuality, setSelectedQuality] = useState('all');
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  
  if (!matchStreams || !matchStreams.channels) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center space-x-3 mb-4">
          <Tv className="h-6 w-6 text-gray-600" />
          <h3 className="text-lg font-semibold">Broadcasting Channels</h3>
        </div>
        <div className="text-center py-8 text-gray-500">
          <p>No channels available</p>
        </div>
      </div>
    );
  }
  
  // Get channels to display based on filters
  const getDisplayChannels = () => {
    let channels = matchStreams.channels;
    
    // Filter by quality
    if (selectedQuality !== 'all' && matchStreams.byQuality[selectedQuality]) {
      channels = matchStreams.byQuality[selectedQuality];
    }
    
    // Filter by language  
    if (selectedLanguage !== 'all') {
      channels = channels.filter(ch => ch.language === selectedLanguage);
    }
    
    return channels.slice(0, 50); // Limit to 50 for performance
  };
  
  const displayChannels = getDisplayChannels();
  const qualities = Object.keys(matchStreams.byQuality || {});
  const languages = Object.keys(matchStreams.byLanguage || {});
  
  // No longer need channel selection - channels auto-play
  
  const getQualityColor = (quality) => {
    switch (quality) {
      case '4K': return 'bg-purple-100 text-purple-800';
      case 'FHD': return 'bg-blue-100 text-blue-800';
      case 'HD': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };
  
  const getCountryFlag = (country) => {
    const flags = {
      'UK': '🇬🇧', 'US': '🇺🇸', 'DE': '🇩🇪', 'FR': '🇫🇷', 
      'ES': '🇪🇸', 'IT': '🇮🇹', 'AR': '🇸🇦', 'TR': '🇹🇷',
      'NL': '🇳🇱', 'PT': '🇵🇹', 'PL': '🇵🇱', 'RU': '🇷🇺'
    };
    return flags[country] || '🌍';
  };
  
  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-3">
          <Tv className="h-6 w-6 text-blue-600" />
          <h3 className="text-lg font-semibold">Broadcasting Channels</h3>
        </div>
        <div className="text-sm text-gray-600">
          {matchStreams.total} channels available
        </div>
      </div>
      
      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="flex items-center space-x-2">
          <Filter className="h-4 w-4 text-gray-500" />
          <select 
            value={selectedQuality}
            onChange={(e) => setSelectedQuality(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1 text-sm"
          >
            <option value="all">All Qualities</option>
            {qualities.map(q => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center space-x-2">
          <Globe className="h-4 w-4 text-gray-500" />
          <select 
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1 text-sm"
          >
            <option value="all">All Languages</option>
            {languages.map(lang => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>
        </div>
        
        <div className="text-sm text-gray-500 flex items-center">
          Showing {displayChannels.length} channels
        </div>
      </div>
      
      {/* Channels Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {displayChannels.map((channel) => (
          <div
            key={channel.id}
            className="border border-gray-200 rounded-lg p-3 bg-gray-50 transition-all"
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1 min-w-0">
                <h5 className="font-medium text-sm text-gray-900 truncate group-hover:text-blue-700">
                  {channel.name}
                </h5>
                <div className="flex items-center space-x-2 mt-1">
                  <span className="text-xs text-gray-500">
                    {getCountryFlag(channel.country)} {channel.country}
                  </span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getQualityColor(channel.quality)}`}>
                    {channel.quality}
                  </span>
                </div>
              </div>
              <div className="flex-shrink-0 ml-2">
                <Tv className="h-4 w-4 text-green-600" />
              </div>
            </div>
            
            {channel.language && (
              <div className="text-xs text-gray-500">
                🗣️ {channel.language}
              </div>
            )}
            
            {/* Show stream URL for testing */}
            {channel.streamUrl && (
              <div className="text-xs text-blue-600 mt-1 font-mono bg-blue-50 p-1 rounded">
                🎯 {channel.streamUrl}
              </div>
            )}
          </div>
        ))}
      </div>
      
      {displayChannels.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <p>No channels match your filters</p>
        </div>
      )}
      
      {displayChannels.length > 0 && (
        <div className="mt-6 p-4 bg-green-50 rounded-lg">
          <div className="flex items-center space-x-2 text-green-800">
            <Tv className="h-4 w-4" />
            <span className="text-sm font-medium">
              ✅ Channels automatically playing best quality in selected language
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default MatchChannels;