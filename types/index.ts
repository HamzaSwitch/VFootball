// Core Types for VFootball IPTV Platform
// Simple types for "show today's matches with channels"

export interface Match {
  id: number;
  teams: {
    home: { name: string };
    away: { name: string };
  };
  fixture: {
    date: string;
    status: { short: string };
  };
  league?: { name: string };
  channels?: string[];
}

export interface Channel {
  name: string;
  streamUrl: string;
  language?: string;
  logo?: string;
  provider?: string;
}

export interface Stream {
  name: string;
  provider: string;
  streamUrl: string;
  quality?: string;
  language?: string;
  logo?: string;
  score?: number;
}

export interface Provider {
  name: string;
  type: string;
  url: string;
  username: string;
  password: string;
  enabled: boolean;
}

export interface ProviderHealth {
  isHealthy: boolean;
  lastChecked: number;
  consecutiveFailures: number;
  errorDetails?: string;
  lastSuccess?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp?: string;
}

export interface MatchesResponse extends ApiResponse<Match[]> {
  date: string;
  count: number;
  matches: Match[];
}

export interface ChannelsResponse extends ApiResponse<Channel[]> {
  count: number;
  channels: Channel[];
}

export interface StreamResponse extends ApiResponse<Stream> {
  found: boolean;
  channel?: Stream;
}