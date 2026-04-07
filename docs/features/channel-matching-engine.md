# Intelligent Channel Matching Engine

## Problem Statement

Current fuzzy matching creates incorrect channel mappings with low confidence scores (~53%), resulting in:
- Caribbean channels mapped to beIN Sports
- Wrong channel numbers (beIN 1 mapped to beIN 2)
- Cross-region mismatches (MENA vs France vs Indonesia)
- 10 channels with no streams found

## Solution: Multi-Tier Intelligent Matching

### 1. Channel Name Normalization & Parsing

Extract structured components from channel names:

```javascript
{
  network: "beIN Sports",     // Brand/Network name
  number: "1",                // Channel number (1, 2, 3, Premium, etc.)
  subchannel: "Premium",      // Sub-channel identifier
  region: "MENA",             // Geographic region
  language: "AR",             // Language code
  quality: "HD",              // Quality indicator
  category: "Sports"          // Content category
}
```

#### Example Normalizations:

| Original Name | Parsed Structure |
|--------------|------------------|
| `beIN Sports 1 HD (MENA)` | `{network: "beIN Sports", number: "1", region: "MENA", quality: "HD"}` |
| `Ar-B_SPORT1` | `{network: "beIN Sports", number: "1", region: "MENA", language: "AR"}` |
| `Carib SPORT MAX2 (P)` | `{network: "SportsMax", number: "2", region: "Caribbean"}` |
| `DAZN 1 Germany` | `{network: "DAZN", number: "1", region: "Germany"}` |
| `Sky Sports Premier League HD` | `{network: "Sky Sports", subchannel: "Premier League", quality: "HD"}` |

### 2. Multi-Tier Matching Strategy

#### Tier 1 - Exact Match (Score: 1.0)
✅ **ACCEPT**
- Network name matches exactly
- Channel number matches exactly
- Region matches or is compatible

#### Tier 2 - Strong Match (Score: 0.8-0.95)
✅ **ACCEPT** with verification
- Network name matches (normalized)
- Channel number matches
- Region different BUT same language/content rights
- Quality/language variants acceptable

#### Tier 3 - Weak Match (Score: 0.5-0.79)
❌ **REJECT**
- Same category (sports) but different networks
- Similar network name but different numbers
- Too unreliable for production use

#### Tier 4 - No Match (Score: <0.5)
❌ **REJECT**
- Different networks entirely
- Cross-category matches

### 3. Region/Language Compatibility Matrix

Channels with same network name but different regions are **NOT compatible**:

```
beIN Sports MENA (AR/EN) ≠ beIN Sports France (FR) ≠ beIN Sports Indonesia (ID)
DAZN Germany ≠ DAZN Canada ≠ DAZN Spain
Sky Sports UK ≠ Sky Sports Italy ≠ Sky Deutschland
SportsMax Caribbean ≠ beIN Sports MENA
```

**Exception**: If content rights overlap (e.g., same league broadcast in multiple regions), regions may be compatible.

### 4. Channel Number Validation

Channel numbers MUST match exactly:

```
beIN Sports 1 ≠ beIN Sports 2 ≠ beIN Sports Premium
Sky Sports Main Event ≠ Sky Sports Premier League
DAZN 1 ≠ DAZN 2
```

### 5. Network Name Normalization Database

Common IPTV naming patterns:

```javascript
{
  "B_SPORT": "beIN Sports",
  "Ar-B_SPORT": "beIN Sports",
  "BEIN": "beIN Sports",
  "SKY_SPORT": "Sky Sports",
  "Carib SPORT MAX": "SportsMax",
  "ESPN_": "ESPN",
  // ... extensive mapping table
}
```

### 6. Language/Character Set Detection

Use character detection to identify:
- Arabic scripts → MENA/Middle East channels
- Latin scripts → Western channels
- Asian scripts → Asian channels

This helps validate region compatibility.

## Implementation Plan

### Phase 1: Channel Parser
**File**: `backend/utils/channelParser.js`

- Parse channel names into structured components
- Extract network, number, region, language, quality
- Handle various IPTV naming conventions

### Phase 2: Normalization Database
**File**: `backend/data/channel-normalization.json`

- Map IPTV provider naming variants to standard names
- Include region codes, language codes
- Maintain network aliases

### Phase 3: Intelligent Matcher
**File**: `backend/utils/intelligentChannelMatcher.js`

- Implement tier-based matching logic
- Score matches based on component similarity
- Apply region/language compatibility rules
- Reject matches below 0.8 threshold

### Phase 4: Update EPG Indexer
**File**: `backend/utils/epgChannelIndexer.js`

- Replace current fuzzy matching with intelligent matcher
- Re-index all 200 EPG channels
- Generate match confidence reports

### Phase 5: Manual Mapping Support
**File**: `backend/data/manual-channel-mappings.json`

- For channels that can't auto-match
- Maintain human-verified mappings
- Override auto-matching when needed

## Success Metrics

- **Match confidence** ≥ 0.8 for all matches
- **Zero cross-network** matches (no SportsMax → beIN)
- **Zero wrong-number** matches (no beIN 1 → beIN 2)
- **Zero cross-region** matches (no MENA → Indonesia)
- **All 200 channels** matched or flagged for manual review

## Expected Outcomes

1. **Accurate mappings** for 180+ channels (Tier 1 & 2)
2. **Manual review queue** for remaining channels
3. **Stream quality improvement** with correct channel matches
4. **User trust** with verified channel data

## Technical References

- XMLTV EPG standards: https://github.com/iptv-org/epg
- EPG matching best practices: https://iptveditor.com/
- Regional broadcasting info: Wikipedia sports channel lists
