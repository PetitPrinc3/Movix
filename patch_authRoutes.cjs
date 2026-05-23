const fs = require('fs');
const file = 'API/Mainapi/routes/authRoutes.js';
let code = fs.readFileSync(file, 'utf8');

// 1. Add requires for ldapts and authConfig
const reqs = `const { Client } = require('ldapts');
const { getAuthConfig, getPublicAuthConfig } = require('../utils/authConfig');`;
code = code.replace(/const \{ v4: uuidv4 \} = require\('uuid'\);/, "const { v4: uuidv4 } = require('uuid');\n" + reqs);

// 2. Add SSO & LDAP verify functions
const newFuncs = `
async function verifySsoAccessToken(accessToken, issuerUrl) {
  const userInfoUrl = issuerUrl.replace(/\\/$/, '') + '/userinfo';
  const resp = await axios.get(userInfoUrl, {
    headers: { Authorization: \`Bearer \${accessToken}\` },
    timeout: 10000,
  });
  const user = resp.data;
  if (!user || !user.sub) {
    throw new Error('Token SSO invalide');
  }
  return user;
}

function buildSsoProfile(user, provider) {
  return {
    id: String(user.sub),
    username: user.name || user.preferred_username || user.email || \`\${provider}-\${user.sub}\`,
    avatar: user.picture || DEFAULT_AVATAR,
    provider,
    createdAt: new Date().toISOString(),
  };
}

async function verifyLdapUser(url, bindDn, bindPassword, searchBase, searchFilter, username, password) {
  const client = new Client({ url });
  try {
    if (bindDn) await client.bind(bindDn, bindPassword);
    const filter = searchFilter.replace('{{username}}', username);
    const { searchEntries } = await client.search(searchBase, { filter });
    if (searchEntries.length === 0) {
      throw new Error('Utilisateur introuvable dans le LDAP');
    }
    const userDn = searchEntries[0].dn;
    const userClient = new Client({ url });
    await userClient.bind(userDn, password);
    await userClient.unbind();
    return { id: username, username, provider: 'ldap' };
  } finally {
    try { await client.unbind(); } catch(e){}
  }
}
`;
code = code.replace(/function buildGoogleProfile\(user\) \{[\s\S]*?\}\n/, match => match + newFuncs);

// 3. Update resolveProviderIdentity
code = code.replace(/async function resolveProviderIdentity\(provider, body\) \{[\s\S]*?default:/, match => {
  return match.replace("default:", `
    case 'authelia':
    case 'authentik':
    case 'keycloak': {
      const accessToken = body?.access_token;
      if (!accessToken) return { success: false, status: 400, error: 'access_token requis' };
      const config = await getAuthConfig();
      const ssoConfig = config.methods[provider];
      if (!ssoConfig || !ssoConfig.enabled || !ssoConfig.issuerUrl) {
        return { success: false, status: 400, error: 'Provider non configuré' };
      }
      const user = await verifySsoAccessToken(accessToken, ssoConfig.issuerUrl);
      return {
        success: true, provider, providerUserId: String(user.sub),
        authData: { userProfile: buildSsoProfile(user, provider), provider },
        externalUser: user,
      };
    }
    case 'ldap': {
      const { username, password } = body || {};
      if (!username || !password) return { success: false, status: 400, error: 'Identifiants requis' };
      const config = await getAuthConfig();
      const ldapConfig = config.methods.ldap;
      if (!ldapConfig || !ldapConfig.enabled || !ldapConfig.url) {
        return { success: false, status: 400, error: 'LDAP non configuré' };
      }
      const user = await verifyLdapUser(ldapConfig.url, ldapConfig.bindDn, ldapConfig.bindPassword, ldapConfig.searchBase, ldapConfig.searchFilter, username, password);
      return {
        success: true, provider, providerUserId: user.id,
        authData: { userProfile: { id: user.id, username: user.username, avatar: DEFAULT_AVATAR, provider: 'ldap' }, provider: 'ldap' },
        externalUser: user,
      };
    }
    default:`);
});

// 4. Add routes
const routes = `
// GET /methods
router.get('/methods', async (req, res) => {
  try {
    const methods = await getPublicAuthConfig();
    res.status(200).json({ success: true, methods });
  } catch (error) {
    console.error('Error fetching auth methods:', error);
    res.status(500).json({ success: false, error: 'Erreur interne' });
  }
});

// POST /sso/verify
router.post('/:provider(authelia|authentik|keycloak)/verify', authRateLimit, async (req, res) => {
  try {
    const provider = req.params.provider;
    const { access_token: accessToken } = req.body || {};
    if (!accessToken) return res.status(400).json({ success: false, error: 'access_token requis' });
    
    const config = await getAuthConfig();
    const ssoConfig = config.methods[provider];
    if (!ssoConfig || !ssoConfig.enabled || !ssoConfig.issuerUrl) {
      return res.status(400).json({ success: false, error: 'Provider non configuré' });
    }
    
    const user = await verifySsoAccessToken(accessToken, ssoConfig.issuerUrl);
    const payload = await finalizeResolvedSession(req, {
      provider,
      providerUserId: String(user.sub),
      fallbackUserType: 'oauth',
      sourceAuthData: { userProfile: buildSsoProfile(user, provider), provider },
      externalUser: user,
    });
    return res.status(200).json(payload);
  } catch (error) {
    console.error('SSO verify error:', error.message);
    return res.status(401).json({ success: false, error: 'Échec de la vérification SSO' });
  }
});

// POST /ldap/login
router.post('/ldap/login', authRateLimit, async (req, res) => {
  try {
    const { username, password, turnstileToken } = req.body;
    if (!username || !password) return res.status(400).json({ success: false, error: 'Identifiants requis' });
    
    const turnstileResult = await verifyTurnstileFromRequest(req, turnstileToken);
    if (!turnstileResult.valid) {
      return res.status(turnstileResult.status).json({ success: false, error: turnstileResult.error });
    }
    
    const config = await getAuthConfig();
    const ldapConfig = config.methods.ldap;
    if (!ldapConfig || !ldapConfig.enabled || !ldapConfig.url) {
      return res.status(400).json({ success: false, error: 'LDAP non configuré' });
    }
    
    const user = await verifyLdapUser(ldapConfig.url, ldapConfig.bindDn, ldapConfig.bindPassword, ldapConfig.searchBase, ldapConfig.searchFilter, username, password);
    const payload = await finalizeResolvedSession(req, {
      provider: 'ldap',
      providerUserId: user.id,
      fallbackUserType: 'oauth',
      sourceAuthData: { userProfile: { id: user.id, username: user.username, avatar: DEFAULT_AVATAR, provider: 'ldap' }, provider: 'ldap' },
      externalUser: user,
    });
    
    return res.status(200).json({
      ...payload,
      userId: payload.account.userId,
      userProfile: payload.authData.userProfile,
      message: 'Connexion LDAP réussie',
    });
  } catch (error) {
    console.error('LDAP login error:', error.message);
    return res.status(401).json({ success: false, error: 'Échec de la connexion LDAP' });
  }
});
`;

code = code.replace(/\/\/ === Routes ===\n/, "// === Routes ===\n" + routes);

fs.writeFileSync(file, code);
