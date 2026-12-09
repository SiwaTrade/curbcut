// Stand-in for @forge/api in the offline harness: requestJira is served by the
// in-memory FakeJira, and route() encodes interpolated values like Forge does.
import { jira } from './fake-jira';

export type Route = { value: string };

export function route(strings: TemplateStringsArray, ...values: unknown[]): Route {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < values.length) {
      const inQuery = out.includes('?');
      out += inQuery ? encodeURIComponent(String(values[i])).replace(/%2C/g, ',') : encodeURIComponent(String(values[i]));
    }
  });
  return { value: out };
}

const requestJira = async (r: Route, init: { method?: string; body?: string } = {}) => {
  const res = jira.handle(init.method ?? 'GET', decodeURI(r.value), init.body ? JSON.parse(init.body) : undefined);
  const text = res.body === undefined ? '' : JSON.stringify(res.body);
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    text: async () => text,
    json: async () => (text ? JSON.parse(text) : undefined),
  };
};

const api = {
  asUser: () => ({ requestJira }),
  asApp: () => ({ requestJira }),
};

export default api;
