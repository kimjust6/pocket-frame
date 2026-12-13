/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const albums = app.findCollectionByNameOrId("flame_albums")
  if (albums) {
    const nameField = albums.fields.getByName("name")
    if (nameField) nameField.max = 120

    const immichUrlField = albums.fields.getByName("immich_url")
    if (immichUrlField) immichUrlField.max = 2048

    const amazonUrlField = albums.fields.getByName("amazon_url")
    if (amazonUrlField) amazonUrlField.max = 2048

    const fallbackUrlsField = albums.fields.getByName("fallback_urls")
    if (fallbackUrlsField) fallbackUrlsField.maxSize = 65536

    app.save(albums)
  }
}, (app) => {
  const albums = app.findCollectionByNameOrId("flame_albums")
  if (albums) {
    const nameField = albums.fields.getByName("name")
    if (nameField) nameField.max = 0

    const immichUrlField = albums.fields.getByName("immich_url")
    if (immichUrlField) immichUrlField.max = 0

    const amazonUrlField = albums.fields.getByName("amazon_url")
    if (amazonUrlField) amazonUrlField.max = 0

    const fallbackUrlsField = albums.fields.getByName("fallback_urls")
    if (fallbackUrlsField) fallbackUrlsField.maxSize = 0

    app.save(albums)
  }
})
