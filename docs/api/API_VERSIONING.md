# VFootball API Versioning Strategy

## Overview
This document outlines the API versioning strategy for the VFootball platform to ensure backward compatibility and smooth deployments across separate frontend and backend hosts.

## Versioning Scheme

### Semantic Versioning (SemVer)
We use semantic versioning: `MAJOR.MINOR.PATCH`

- **MAJOR**: Breaking changes that require frontend updates
- **MINOR**: New features that are backward compatible
- **PATCH**: Bug fixes and performance improvements

### Current API Version: `1.0.0`

## Implementation Strategy

### 1. Header-Based Versioning
- **Request Header**: `API-Version: 1.0`
- **Response Header**: `API-Version: 1.0.0`
- **Default**: If no version specified, use latest stable version

### 2. URL Versioning (Fallback)
- Format: `/api/v1/matches`
- Current: `/api/matches` (maps to v1)

### 3. Version Compatibility Matrix

| Frontend Version | Backend API Version | Status |
|------------------|-------------------|--------|
| 1.0.x           | 1.0.x            | ✅ Fully Compatible |
| 1.1.x           | 1.0.x            | ⚠️  Limited Features |
| 1.0.x           | 1.1.x            | ✅ Backward Compatible |

## Breaking Changes Policy

### What Constitutes a Breaking Change?
- Removing API endpoints
- Changing response structure
- Modifying required parameters
- Changing HTTP status codes
- Renaming fields in responses

### Non-Breaking Changes
- Adding new endpoints
- Adding optional parameters
- Adding new fields to responses
- Performance improvements
- Bug fixes

## Deployment Strategy

### Rolling Updates
1. **Backend First**: Deploy new backend version with backward compatibility
2. **Frontend Next**: Deploy frontend to use new features
3. **Cleanup**: Remove old API versions after grace period (3 months)

### Version Support Policy
- **Current Version**: Full support and active development
- **Previous Major Version**: Security updates only (6 months)
- **Deprecated Versions**: End-of-life notice (3 months)

## Implementation Examples

### Backend Response Headers
```javascript
app.use((req, res, next) => {
  res.setHeader('API-Version', '1.0.0');
  res.setHeader('API-Compatible-Versions', '1.0.x');
  next();
});
```

### Frontend API Version Request
```javascript
const api = axios.create({
  headers: {
    'API-Version': '1.0',
    'Accept': 'application/json'
  }
});
```

### Error Response for Unsupported Versions
```json
{
  "error": "API_VERSION_UNSUPPORTED",
  "message": "API version 2.0 is not supported. Supported versions: 1.0.x",
  "supportedVersions": ["1.0.x"],
  "upgradeUrl": "https://docs.vfootball.com/api/migration"
}
```

## Version Detection & Monitoring

### Health Check Endpoint
```
GET /api/health
Response:
{
  "status": "healthy",
  "version": "1.0.0",
  "supportedVersions": ["1.0.x"],
  "deprecated": [],
  "sunset": []
}
```

### Metrics to Track
- API version usage distribution
- Deprecated endpoint usage
- Version mismatch errors
- Client upgrade patterns

## Migration Guides

### Frontend Migration Checklist
- [ ] Update API base URL environment variables
- [ ] Test all API endpoints with new version
- [ ] Update error handling for new response formats
- [ ] Update TypeScript types if applicable
- [ ] Test deployment pipeline

### Backend Migration Checklist
- [ ] Maintain backward compatibility
- [ ] Add version detection middleware
- [ ] Update CORS configuration
- [ ] Test with previous frontend versions
- [ ] Update documentation

## Emergency Procedures

### Version Rollback
1. **Immediate**: Roll back backend to previous stable version
2. **Communication**: Notify frontend teams of compatibility issues
3. **Investigation**: Identify root cause of breaking changes
4. **Resolution**: Fix issues and redeploy with proper versioning

### Hotfix Deployment
- Patch versions can be deployed independently
- No coordination required between frontend/backend for patches
- Follow standard CI/CD pipeline

## Documentation

### API Documentation Versioning
- Maintain separate documentation for each major version
- Include migration guides between versions
- Provide compatibility matrices
- Update examples with version headers

### Change Log Format
```markdown
## [1.1.0] - 2025-01-15
### Added
- New streaming quality endpoints
- Enhanced channel metadata

### Changed
- Improved error response format (backward compatible)

### Deprecated
- `/api/channels/old-format` (use `/api/channels` instead)

### Security
- Enhanced authentication for admin endpoints
```

This versioning strategy ensures smooth deployments and maintains compatibility between separately hosted frontend and backend services.