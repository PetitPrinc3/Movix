const { getPool } = require('../mysqlPool');

// Cache the auth config to avoid querying the database too frequently
let cachedAuthConfig = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute cache

/**
 * Returns the effective authentication configuration.
 * It reads from the `settings` table (keys starting with 'auth_')
 * and falls back to `process.env` values if not found or empty.
 */
async function getAuthConfig() {
  const now = Date.now();
  
  if (cachedAuthConfig && (now - lastCacheTime < CACHE_TTL_MS)) {
    return cachedAuthConfig;
  }

  const pool = getPool();
  let dbSettings = {};

  if (pool) {
    try {
      const [rows] = await pool.execute("SELECT `key`, `value` FROM settings WHERE `key` LIKE 'auth_%'");
      for (const row of rows) {
        dbSettings[row.key] = row.value;
      }
    } catch (error) {
      console.error('Error fetching auth settings from DB, falling back to .env:', error.message);
    }
  }

  const getSetting = (key, defaultValue = '') => {
    if (dbSettings[key] !== undefined && dbSettings[key] !== null && dbSettings[key] !== '') {
      return dbSettings[key];
    }
    if (process.env[key.toUpperCase()] !== undefined) {
      return process.env[key.toUpperCase()];
    }
    return defaultValue;
  };

  const getBoolSetting = (key, defaultValue = false) => {
    const val = getSetting(key);
    if (val === 'true' || val === '1' || val === true) return true;
    if (val === 'false' || val === '0' || val === false) return false;
    return defaultValue;
  };

  const config = {
    methods: {
      discord: {
        enabled: getBoolSetting('auth_discord_enabled', true),
        clientId: getSetting('auth_discord_client_id'),
        clientSecret: getSetting('auth_discord_client_secret'),
      },
      google: {
        enabled: getBoolSetting('auth_google_enabled', true),
        clientId: getSetting('auth_google_client_id'),
        clientSecret: getSetting('auth_google_client_secret'),
      },
      bip39: {
        enabled: getBoolSetting('auth_bip39_enabled', true),
      },
      authelia: {
        enabled: getBoolSetting('auth_authelia_enabled', false),
        clientId: getSetting('auth_authelia_client_id'),
        authUrl: getSetting('auth_authelia_auth_url'),
        userInfoUrl: getSetting('auth_authelia_userinfo_url'),
      },
      authentik: {
        enabled: getBoolSetting('auth_authentik_enabled', false),
        clientId: getSetting('auth_authentik_client_id'),
        authUrl: getSetting('auth_authentik_auth_url'),
        userInfoUrl: getSetting('auth_authentik_userinfo_url'),
      },
      keycloak: {
        enabled: getBoolSetting('auth_keycloak_enabled', false),
        clientId: getSetting('auth_keycloak_client_id'),
        authUrl: getSetting('auth_keycloak_auth_url'),
        userInfoUrl: getSetting('auth_keycloak_userinfo_url'),
      },
      ldap: {
        enabled: getBoolSetting('auth_ldap_enabled', false),
        url: getSetting('auth_ldap_url'),
        bindDn: getSetting('auth_ldap_bind_dn'),
        bindPassword: getSetting('auth_ldap_bind_password'),
        searchBase: getSetting('auth_ldap_search_base'),
        searchFilter: getSetting('auth_ldap_search_filter', '(uid={{username}})'),
      }
    }
  };

  cachedAuthConfig = config;
  lastCacheTime = now;

  return config;
}

/**
 * Returns only the public configuration safe to send to the frontend.
 */
async function getPublicAuthConfig() {
  const config = await getAuthConfig();
  const publicConfig = {};

  for (const [provider, details] of Object.entries(config.methods)) {
    publicConfig[provider] = {
      enabled: details.enabled,
    };
    if (details.clientId) {
      publicConfig[provider].clientId = details.clientId;
    }
    if (details.authUrl) {
      publicConfig[provider].authUrl = details.authUrl;
    }
  }

  return publicConfig;
}

/**
 * Force clear the cache (useful when settings are updated in admin panel).
 */
function invalidateAuthConfigCache() {
  cachedAuthConfig = null;
  lastCacheTime = 0;
}

module.exports = {
  getAuthConfig,
  getPublicAuthConfig,
  invalidateAuthConfigCache
};
