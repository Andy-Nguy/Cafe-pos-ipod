let accessToken: string | null = null;

/**
 * In-memory access token store.
 * Tokens are intentionally never persisted to localStorage or sessionStorage.
 */
export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken;
  },
  setAccessToken(token: string | null): void {
    accessToken = token;
  },
  clear(): void {
    accessToken = null;
  },
};
