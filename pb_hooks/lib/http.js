// Shared HTTP helper for PocketBase JSVM hooks

function fetchJson(
    url,
    headers = { accept: 'application/json' },
    timeout = 10
) {
    const res = $http.send({
        url,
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
