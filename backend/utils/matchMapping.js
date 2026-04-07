const Fuse = require('fuse.js');

/**
 * Match Mapping Utility
 * Maps API-Football matches to EPG/Manual data with fuzzy matching
 * Improves team name normalization and similarity scoring
 */
class MatchMapper {
  constructor() {
    // Team name aliases for better matching
    this.teamAliases = {
      // English teams
      'man utd': 'manchester united',
      'man united': 'manchester united',
      'manchester utd': 'manchester united',
      'man city': 'manchester city',
      'spurs': 'tottenham',
      'tottenham hotspur': 'tottenham',
      'newcastle': 'newcastle united',
      'west ham': 'west ham united',

      // Spanish teams
      'athletic bilbao': 'athletic club',
      'athletic': 'athletic club',
      'real sociedad': 'sociedad',
      'atletico madrid': 'atletico',
      'atleti': 'atletico',
      'barca': 'barcelona',
      'barça': 'barcelona',
      'sevilla fc': 'sevilla',

      // Italian teams
      'inter': 'inter milan',
      'internazionale': 'inter milan',
      'ac milan': 'milan',

      // German teams
      'bayern': 'bayern munich',
      'bayern münchen': 'bayern munich',
      'dortmund': 'borussia dortmund',
      'bvb': 'borussia dortmund',
      'leverkusen': 'bayer leverkusen',
      'gladbach': 'borussia monchengladbach',

      // French teams
      'psg': 'paris saint germain',
      'paris sg': 'paris saint germain',
      'marseille': 'olympique marseille',
      'om': 'olympique marseille',
      'lyon': 'olympique lyon',
      'ol': 'olympique lyon',

      // Portuguese teams
      'porto': 'fc porto',
      'benfica': 'sl benfica',
      'sporting': 'sporting cp',
      'sporting lisbon': 'sporting cp'
    };

    // Competition aliases
    this.competitionAliases = {
      'epl': 'premier league',
      'pl': 'premier league',
      'ucl': 'champions league',
      'cl': 'champions league',
      'uel': 'europa league',
      'el': 'europa league',
      'la liga': 'laliga',
      'serie a': 'serie a',
      'bundesliga': 'bundesliga',
      'ligue 1': 'ligue 1'
    };
  }

  /**
   * Normalize team name for better matching
   * @param {string} name - Raw team name
   * @returns {string} Normalized team name
   */
  normalizeTeamName(name) {
    if (!name) return '';

    let normalized = name.toLowerCase().trim();

    // Remove extra whitespace
    normalized = normalized.replace(/\s+/g, ' ');

    // Remove common prefixes
    normalized = normalized.replace(/^(fc|cf|ac|as|sc|cd|rc|ud|rcd)\s+/i, '');

    // Remove common suffixes
    normalized = normalized.replace(/\s+(fc|cf|ac|as|sc|cd|united|city|town|rovers|wanderers|athletic|albion|hotspur|club|deportivo|sporting)$/i, '');

    // Remove specific prefixes
    normalized = normalized.replace(/^(real|club|deportivo|athletic|sporting|olympique|borussia)\s+/i, '');

    // Normalize accents and special characters
    const accentMap = {
      'á': 'a', 'à': 'a', 'ã': 'a', 'â': 'a', 'ä': 'a',
      'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
      'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
      'ó': 'o', 'ò': 'o', 'õ': 'o', 'ô': 'o', 'ö': 'o',
      'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
      'ñ': 'n', 'ç': 'c'
    };

    Object.entries(accentMap).forEach(([accented, plain]) => {
      normalized = normalized.replace(new RegExp(accented, 'g'), plain);
    });

    // Apply team aliases
    if (this.teamAliases[normalized]) {
      normalized = this.teamAliases[normalized];
    }

    return normalized.trim();
  }

  /**
   * Calculate similarity between two team names
   * @param {string} team1
   * @param {string} team2
   * @returns {number} Similarity score 0-1
   */
  calculateTeamSimilarity(team1, team2) {
    const norm1 = this.normalizeTeamName(team1);
    const norm2 = this.normalizeTeamName(team2);

    // Exact match
    if (norm1 === norm2) return 1.0;

    // One contains the other (high similarity)
    if (norm1.includes(norm2) || norm2.includes(norm1)) {
      // Longer match = higher score
      const minLen = Math.min(norm1.length, norm2.length);
      const maxLen = Math.max(norm1.length, norm2.length);
      return 0.7 + (minLen / maxLen) * 0.3; // 0.7-1.0 range
    }

    // Word-level matching with weighted scoring
    const words1 = norm1.split(' ').filter(w => w.length > 2);
    const words2 = norm2.split(' ').filter(w => w.length > 2);

    if (words1.length === 0 || words2.length === 0) return 0;

    // Count exact word matches
    const exactMatches = words1.filter(w1 => words2.includes(w1)).length;

    // Count partial word matches
    const partialMatches = words1.filter(w1 =>
      words2.some(w2 => w1.includes(w2) || w2.includes(w1))
    ).length;

    // Weighted score: exact matches worth more
    const score = (exactMatches * 2 + partialMatches) / (Math.max(words1.length, words2.length) * 2);

    return Math.min(score, 0.95); // Cap at 0.95 to reserve 1.0 for exact
  }

  /**
   * Normalize competition/league name
   * @param {string} name
   * @returns {string}
   */
  normalizeCompetition(name) {
    if (!name) return '';

    let normalized = name.toLowerCase().trim();

    // Apply competition aliases
    if (this.competitionAliases[normalized]) {
      normalized = this.competitionAliases[normalized];
    }

    return normalized;
  }

  /**
   * Calculate league similarity
   * @param {string} league1
   * @param {string} league2
   * @returns {number} Score 0-1
   */
  calculateLeagueSimilarity(league1, league2) {
    const norm1 = this.normalizeCompetition(league1);
    const norm2 = this.normalizeCompetition(league2);

    if (norm1 === norm2) return 1.0;
    if (norm1.includes(norm2) || norm2.includes(norm1)) return 0.8;

    return 0.5; // Default neutral score if leagues don't match
  }

  /**
   * Parse match time
   * @param {string} dateString
   * @returns {Object} {hour, minute}
   */
  parseMatchTime(dateString) {
    const date = new Date(dateString);
    return {
      hour: date.getHours(),
      minute: date.getMinutes()
    };
  }

  /**
   * Check if two times match within tolerance
   * @param {Object} time1
   * @param {Object} time2
   * @param {number} toleranceMinutes
   * @returns {boolean}
   */
  isTimeMatch(time1, time2, toleranceMinutes = 30) {
    const diff = Math.abs((time1.hour * 60 + time1.minute) - (time2.hour * 60 + time2.minute));
    return diff <= toleranceMinutes;
  }

  /**
   * Calculate overall match score
   * @param {Object} match1 - First match data
   * @param {Object} match2 - Second match data
   * @returns {Object} {score, breakdown}
   */
  calculateMatchScore(match1, match2) {
    // Team similarity (most important)
    const homeSimilarity = this.calculateTeamSimilarity(
      match1.teams?.home?.name || match1.homeTeam,
      match2.teams?.home?.name || match2.homeTeam
    );

    const awaySimilarity = this.calculateTeamSimilarity(
      match1.teams?.away?.name || match1.awayTeam,
      match2.teams?.away?.name || match2.awayTeam
    );

    const teamScore = (homeSimilarity + awaySimilarity) / 2;

    // League similarity (secondary)
    const leagueSimilarity = this.calculateLeagueSimilarity(
      match1.league?.name || match1.competition || '',
      match2.league?.name || match2.competition || ''
    );

    // Time similarity (optional boost)
    let timeScore = 0.7; // Default neutral
    if (match1.date && match2.date) {
      const time1 = this.parseMatchTime(match1.date);
      const time2 = this.parseMatchTime(match2.date);
      timeScore = this.isTimeMatch(time1, time2, 30) ? 1.0 : 0.5;
    }

    // Weighted score: Teams (70%), League (20%), Time (10%)
    const totalScore = (teamScore * 0.7) + (leagueSimilarity * 0.2) + (timeScore * 0.1);

    return {
      score: totalScore,
      breakdown: {
        teams: teamScore,
        league: leagueSimilarity,
        time: timeScore,
        homeSimilarity,
        awaySimilarity
      }
    };
  }

  /**
   * Find best match from API matches for a given match
   * @param {Object} targetMatch - Match to find
   * @param {Array} apiMatches - Array of API matches to search
   * @param {number} minScore - Minimum score threshold (default 0.6)
   * @returns {Object|null} Best match or null
   */
  findBestMatch(targetMatch, apiMatches, minScore = 0.6) {
    let bestMatch = null;
    let bestScore = 0;
    let bestBreakdown = null;

    apiMatches.forEach((apiMatch) => {
      const result = this.calculateMatchScore(targetMatch, apiMatch);

      if (result.score > bestScore) {
        bestScore = result.score;
        bestMatch = apiMatch;
        bestBreakdown = result.breakdown;
      }
    });

    if (bestScore >= minScore) {
      return {
        match: bestMatch,
        score: bestScore,
        breakdown: bestBreakdown
      };
    }

    return null;
  }

  /**
   * Map multiple matches from one source to another
   * ALLOWS MANY-TO-ONE: Multiple source matches can map to the same target
   * This is intentional for multi-channel broadcasting scenarios
   * @param {Array} sourceMatches - Matches to map (e.g., EPG data from multiple channels)
   * @param {Array} targetMatches - Matches to map to (e.g., API-Football fixtures)
   * @param {number} minScore - Minimum score threshold
   * @returns {Array} Mapped matches with scores (multiple sources can map to same target)
   */
  mapMatches(sourceMatches, targetMatches, minScore = 0.6) {
    const mapped = [];

    sourceMatches.forEach((sourceMatch, index) => {
      console.log(`\n🔍 [${index + 1}/${sourceMatches.length}] Mapping: ${sourceMatch.teams?.home?.name || sourceMatch.homeTeam} vs ${sourceMatch.teams?.away?.name || sourceMatch.awayTeam}`);

      // Match against ALL target matches (no deduplication)
      // This allows multiple EPG programs (channels) to match the same API fixture
      const result = this.findBestMatch(
        sourceMatch,
        targetMatches,
        minScore
      );

      if (result) {
        console.log(`✅ MATCHED: ${result.match.teams?.home?.name} vs ${result.match.teams?.away?.name}`);
        console.log(`   Score: ${result.score.toFixed(2)} (teams: ${result.breakdown.teams.toFixed(2)}, league: ${result.breakdown.league.toFixed(2)}, time: ${result.breakdown.time.toFixed(2)})`);

        mapped.push({
          source: sourceMatch,
          target: result.match,
          score: result.score,
          breakdown: result.breakdown
        });
      } else {
        console.log(`❌ NO MATCH (threshold: ${minScore})`);
      }
    });

    console.log(`\n🎯 Mapping result: ${mapped.length}/${sourceMatches.length} source matches mapped`);
    console.log(`   (Multiple sources can map to same target for multi-channel scenarios)`);

    return mapped;
  }
}

module.exports = MatchMapper;
