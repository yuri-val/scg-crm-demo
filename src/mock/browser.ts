// Demo mode: run the real mock server logic in the browser (for the public share link).
// Intercepts fetch() calls to /api/crm/v1/* and /auth/* and answers them with handleMock().
import { handleMock } from './server.mjs';


export function installDemoMock() {
  const origFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let urlObj: URL;
    try { urlObj = new URL(rawUrl, window.location.href); } catch { return origFetch(input as any, init); }
    const path = urlObj.pathname;
    const isMock = path.startsWith('/api/crm/v1') || path.startsWith('/auth/');
    if (!isMock) return origFetch(input as any, init);

    // Rebase onto demo origin path (strip GitHub-Pages base prefix if present)
    const marker = path.indexOf('/api/crm/v1') >= 0 ? path.indexOf('/api/crm/v1') : path.indexOf('/auth/');
    const mockPath = path.slice(marker) + urlObj.search;

    const headers: Record<string, string> = { host: urlObj.host };
    const srcHeaders = init?.headers || (input instanceof Request ? input.headers : undefined);
    if (srcHeaders) {
      const h = new Headers(srcHeaders as any);
      h.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    }
    let bodyText: string | null = null;
    if (init?.body) bodyText = typeof init.body === 'string' ? init.body : new TextDecoder().decode(init.body as ArrayBuffer);
    else if (input instanceof Request && init?.method && !['GET', 'HEAD'].includes(init.method)) {
      try { bodyText = await input.clone().text(); } catch { bodyText = null; }
    }
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const delay = 25 + Math.random() * 55;
    await new Promise(r => setTimeout(r, delay));
    const result: any = await handleMock(method, mockPath, headers, bodyText);
    const respHeaders = new Headers();
    for (const [k, v] of Object.entries(result.headers || {})) {
      if (/^access-control|^vary/i.test(k)) continue; // same-origin constructed Response: keep it simple, auth headers stay readable
      respHeaders.set(k, String(v));
    }
    return new Response(result.body || null, { status: result.status, headers: respHeaders });
  };
}
