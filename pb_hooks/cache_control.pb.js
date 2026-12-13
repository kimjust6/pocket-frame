// PocketBase hook to set Cache-Control and security headers
routerUse((e) => {
    try {
        const headers = e.response.header()
        headers.set('X-Content-Type-Options', 'nosniff')
        headers.set('Referrer-Policy', 'no-referrer')

        if (e.request && e.request.url) {
            const path = e.request.url.Path || e.request.url.path || ''
            // Cache Vite content-hashed static assets for 1 year
            if (path.startsWith('/assets/')) {
                headers.set(
                    'Cache-Control',
                    'public, max-age=31536000, immutable'
                )
            } else if (path === '/favicon.ico') {
                // Cache favicon for 1 week
                headers.set('Cache-Control', 'public, max-age=604800')
            }
        }
    } catch (err) {
        // Silent catch to prevent breaking core routing if structures vary
    }
    return e.next()
})
