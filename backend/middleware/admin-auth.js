/**
 * Admin Authentication Middleware
 */

const authenticateAdmin = (req, res, next) => {
  // Simple authentication - extend as needed
  const authToken = req.headers['x-admin-token'] || req.cookies.adminToken;

  if (!authToken) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // Verify token against environment variable only
  if (!process.env.ADMIN_TOKEN) {
    console.error('🚨 ADMIN_TOKEN not set in environment variables!');
    return res.status(500).json({
      success: false,
      error: 'Server configuration error'
    });
  }

  if (authToken === process.env.ADMIN_TOKEN) {
    req.admin = { authenticated: true };
    next();
  } else {
    return res.status(403).json({
      success: false,
      error: 'Invalid authentication token'
    });
  }
};

const logAdminRequest = (req, res, next) => {
  const sanitizedIp = (req.ip || 'unknown').substring(0, 45); // Prevent log injection
  console.log(`🔐 Admin request: ${req.method} ${req.path} from ${sanitizedIp}`);
  next();
};

const handleAdminError = (err, req, res, next) => {
  console.error('❌ Admin error:', err.message);

  // Don't expose error details in production
  const errorResponse = {
    success: false,
    error: 'Admin operation failed'
  };

  if (process.env.NODE_ENV !== 'production') {
    errorResponse.details = err.message;
  }

  res.status(500).json(errorResponse);
};

const adminService = {
  verifyToken: (token) => {
    return token && token === process.env.ADMIN_TOKEN;
  }
};

module.exports = {
  authenticateAdmin,
  logAdminRequest,
  handleAdminError,
  adminService
};
