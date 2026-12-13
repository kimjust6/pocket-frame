// Shared HTTP helper for PocketBase JSVM hooks

const validation = require(__hooks + '/lib/validation.js')

function fetchJson(
    url,
    headers = { accept: 'application/json' },
    timeout = 10
) {
    const safeUrl = validation.normalizeHttpUrl(url)
    if (!safeUrl) return null
    const res = $http.send({
        url: safeUrl,
        method: 'GET',
        headers,
        timeout,
    })
    if (res.statusCode === 200 && res.json) {
        return res.json
    }
    return null
}

module.exports = {
    fetchJson,
}
