// A small stand-in for the API, for the frontend tests.
export const PROBLEM = {
    id: 1,
    title: 'Binary search',
    difficulty: 'Easy',
    topics: ['Arrays'],
    private: false,
    summary: 'Return the position of the target.',
    link: null,
    credit: 'Adapted from an exercise.',
    signature: { name: 'binary_search', params: [{ name: 'items', type: 'list[int]' }, { name: 'target', type: 'int' }], returns: 'int' },
    starter: { python: 'def binary_search():\n', javascript: 'function binarySearch() {}\n', typescript: 'function binarySearch() {}\n' },
    tests: [{ args: [[2, 5, 8], 8], expected: 2 }],
}

const DEFAULTS = {
    'GET /userId': { userId: 1 },
    'POST /logout': {},
    'GET /problems': [],
    'GET /problems/1': PROBLEM,
    'GET /problems/1/solutions': {},
    'GET /problems/1/note': { content: '', updated_at: null },
    'GET /conversations?problem_id=1': [],
}

/**
 * Replaces fetch. `routes` maps "METHOD /path" to an answer, or to a function of the request body
 * that returns one; { status, body } answers with an error. Unknown routes answer 404.
 */
export function mockApi(routes = {}) {
    const all = { ...DEFAULTS, ...routes }
    const fetch = vi.fn(async (url, options = {}) => {
        const route = `${options.method ?? 'GET'} ${url.split('/api')[1]}`
        let answer = all[route]
        if (typeof answer === 'function') answer = answer(options.body && JSON.parse(options.body))
        if (answer === undefined) answer = { status: 404, body: { error: 'Not found' } }
        const status = answer.status ?? 200
        return { ok: status < 400, status, json: async () => answer.body ?? answer }
    })
    vi.stubGlobal('fetch', fetch)
    return fetch
}
