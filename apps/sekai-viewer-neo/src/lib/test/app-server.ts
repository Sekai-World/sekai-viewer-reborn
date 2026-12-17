// $app/server for tests: a request whose cookies a test can set.
export const requestCookies = new Map<string, string>();

export const getRequestEvent = () => ({
  cookies: { get: (name: string): string | undefined => requestCookies.get(name) }
});
