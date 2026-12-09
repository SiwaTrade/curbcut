// In-memory Jira Cloud used by the offline harness. It implements only the REST
// endpoints CurbCut calls, with the same shapes Jira returns.

type Issue = {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: unknown;
    labels: string[];
    components: { name: string }[];
    issuetype: { id: string; name: string };
    status: { name: string; statusCategory: { key: string } };
    project: { id: string; key: string; name: string };
    fixVersions: { id: string; name: string }[];
  };
  properties: Record<string, unknown>;
};

export class FakeJira {
  issues = new Map<string, Issue>();
  project = {
    id: '10000',
    key: 'SHOP',
    name: 'Acme Shop',
    issueTypes: [
      { id: '1', name: 'Epic', subtask: false, hierarchyLevel: 1 },
      { id: '2', name: 'Story', subtask: false, hierarchyLevel: 0 },
      { id: '3', name: 'Task', subtask: false, hierarchyLevel: 0 },
      { id: '4', name: 'Bug', subtask: false, hierarchyLevel: 0 },
      { id: '5', name: 'Subtask', subtask: true, hierarchyLevel: -1 },
    ],
  };
  versions = [{ id: '20001', name: '2.4', released: false, archived: false }];
  seq = 0;
  calls: string[] = [];
  readOnly = false; // simulate a viewer without edit permission
  rejectSearchProperties = false; // simulate the API refusing "properties"

  createIssue(fields: any): Issue {
    this.seq++;
    const key = `${this.project.key}-${this.seq}`;
    const type = this.project.issueTypes.find((t) => t.id === fields.issuetype?.id) ?? this.project.issueTypes[1];
    const issue: Issue = {
      id: String(10000 + this.seq),
      key,
      fields: {
        summary: fields.summary,
        description: fields.description ?? null,
        labels: fields.labels ?? [],
        components: [],
        issuetype: { id: type.id, name: type.name },
        status: { name: 'To Do', statusCategory: { key: 'new' } },
        project: { id: this.project.id, key: this.project.key, name: this.project.name },
        fixVersions: (fields.fixVersions ?? []).map((v: any) => this.versions.find((x) => x.id === v.id)!).filter(Boolean),
      },
      properties: {},
    };
    this.issues.set(key, issue);
    return issue;
  }

  private match(jql: string): Issue[] {
    const where = jql.split(/ ORDER BY /i)[0];
    const clauses = where.split(/ AND /i).map((c) => c.trim());
    return [...this.issues.values()].filter((i) =>
      clauses.every((c) => {
        let m;
        if ((m = c.match(/^project = "?([^"]+)"?$/i))) return i.fields.project.key === m[1];
        if ((m = c.match(/^labels = "([^"]+)"$/i))) return i.fields.labels.includes(m[1]);
        if ((m = c.match(/^fixVersion = (\d+)$/i))) return i.fields.fixVersions.some((v) => v.id === m[1]);
        if (/^statusCategory != Done$/i.test(c)) return i.fields.status.statusCategory.key !== 'done';
        throw new Error(`FakeJira cannot evaluate JQL clause: ${c}`);
      }),
    );
  }

  private pickFields(i: Issue, fields?: string[]) {
    if (!fields) return i.fields;
    return Object.fromEntries(Object.entries(i.fields).filter(([k]) => fields.includes(k)));
  }

  handle(method: string, url: string, body: any): { status: number; body?: unknown } {
    this.calls.push(`${method} ${url}`);
    const [path, query = ''] = url.split('?');
    const params = new URLSearchParams(query);
    let m: RegExpMatchArray | null;

    if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/([\w-]+)$/))) {
      const issue = this.issues.get(m[1]);
      if (!issue) return { status: 404, body: { errorMessages: ['Issue does not exist'] } };
      if (method === 'GET') {
        if (!(m[2] in issue.properties)) return { status: 404, body: { errorMessages: ['Property not found'] } };
        return { status: 200, body: { key: m[2], value: issue.properties[m[2]] } };
      }
      if (method === 'PUT') {
        if (this.readOnly) return { status: 403, body: { errorMessages: ['You do not have permission to edit issues.'] } };
        const size = JSON.stringify(body).length;
        if (size > 32768) return { status: 400, body: { errorMessages: [`Property value too large: ${size}`] } };
        issue.properties[m[2]] = body;
        return { status: 200, body: {} };
      }
    }
    if ((m = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)$/))) {
      const issue = this.issues.get(m[1]);
      if (!issue) return { status: 404, body: { errorMessages: ['Issue does not exist'] } };
      if (method === 'GET') {
        const fields = params.get('fields')?.split(',');
        return { status: 200, body: { id: issue.id, key: issue.key, fields: this.pickFields(issue, fields) } };
      }
      if (method === 'PUT') {
        if (this.readOnly) return { status: 403, body: { errorMessages: ['You do not have permission to edit issues.'] } };
        if (body?.fields?.description !== undefined) issue.fields.description = body.fields.description;
        return { status: 204 };
      }
    }
    if (path === '/rest/api/3/issue' && method === 'POST') {
      if (this.readOnly) return { status: 403, body: { errorMessages: ['You do not have permission to create issues.'] } };
      const textSize = JSON.stringify(body.fields.description ?? '').length;
      if (textSize > 250000) return { status: 400, body: { errors: { description: 'The entered text is too long.' } } };
      const i = this.createIssue(body.fields);
      return { status: 201, body: { id: i.id, key: i.key } };
    }
    if (path === '/rest/api/3/issue/bulk' && method === 'POST') {
      const issues = body.issueUpdates.map((u: any) => this.createIssue(u.fields));
      return { status: 201, body: { issues: issues.map((i: Issue) => ({ id: i.id, key: i.key })), errors: [] } };
    }
    if (path === '/rest/api/3/search/jql' && method === 'POST') {
      if (body.startAt !== undefined) return { status: 400, body: { errorMessages: ['Invalid request payload. Refer to the REST API documentation and try again.'] } };
      if (this.rejectSearchProperties && body.properties) return { status: 400, body: { errorMessages: ['Invalid request payload. Refer to the REST API documentation and try again.'] } };
      const all = this.match(body.jql);
      const start = body.nextPageToken ? Number(body.nextPageToken) : 0;
      const page = all.slice(start, start + (body.maxResults ?? 50));
      const next = start + page.length;
      return {
        status: 200,
        body: {
          issues: page.map((i) => ({
            id: i.id,
            key: i.key,
            fields: this.pickFields(i, body.fields),
            ...(body.properties ? { properties: Object.fromEntries(body.properties.filter((p: string) => p in i.properties).map((p: string) => [p, i.properties[p]])) } : {}),
          })),
          ...(next < all.length ? { nextPageToken: String(next) } : {}),
          isLast: next >= all.length,
        },
      };
    }
    if ((m = path.match(/^\/rest\/api\/3\/project\/([A-Z]+)$/)) && method === 'GET') {
      if (m[1] !== this.project.key) return { status: 404, body: { errorMessages: ['No project could be found'] } };
      return { status: 200, body: this.project };
    }
    if ((m = path.match(/^\/rest\/api\/3\/project\/([A-Z]+)\/versions$/)) && method === 'GET') {
      return { status: 200, body: this.versions };
    }
    return { status: 404, body: { errorMessages: [`FakeJira: no route for ${method} ${url}`] } };
  }
}

export const jira = new FakeJira();
