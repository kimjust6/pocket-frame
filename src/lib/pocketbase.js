import PocketBase from 'pocketbase'

// Determine PB URL: In dev proxy or same origin
const pbUrl = window.location.origin

export const pb = new PocketBase(pbUrl)

// Helper to get file URL
export function getFileUrl(record, filename, query = {}) {
    if (!record || !filename) return ''
    return pb.files.getUrl(record, filename, query)
}
