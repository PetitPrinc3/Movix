import { setPendingAuthAuthorize, setPendingAuthLink, clearPendingAuthAction } from '../utils/accountAuth';

interface SsoLoginOptions {
  provider: string;
  authUrl: string;
  clientId: string;
  mode?: 'login' | 'link' | 'authorize';
  returnTo?: string;
}

export const ssoAuth = {
  login: (options: SsoLoginOptions) => {
    if (options.mode === 'link') {
      setPendingAuthLink(options.provider, options.returnTo);
    } else if (options.mode === 'authorize') {
      setPendingAuthAuthorize(
        options.returnTo || `${window.location.pathname}${window.location.search}`,
        options.clientId
      );
    } else {
      clearPendingAuthAction();
    }

    const redirectUri = encodeURIComponent(`${window.location.origin}/auth/sso/${options.provider}`);
    const scope = encodeURIComponent('openid profile email');
    const url = `${options.authUrl}?client_id=${options.clientId}&redirect_uri=${redirectUri}&response_type=token&scope=${scope}`;
    
    window.location.replace(url);
  }
};
