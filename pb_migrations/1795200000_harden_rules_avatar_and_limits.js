/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    const activeAlbumOwnershipRule = '(@request.body.active_album:isset = false || @request.body.active_album = "" || active_album.user = @request.auth.id)'
    settings.createRule = `@request.auth.id != "" && user = @request.auth.id && ${activeAlbumOwnershipRule}`
    settings.updateRule = `user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id) && ${activeAlbumOwnershipRule}`
    app.save(settings)
  }

  const users = app.findCollectionByNameOrId("users")
  if (users) {
    const avatarField = users.fields.getByName("avatar")
    if (avatarField) {
      avatarField.mimeTypes = [
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/webp"
      ]
    }
    const shortHandField = users.fields.getByName("shortHand")
    if (shortHandField) {
      shortHandField.max = 64
    }
    const bioField = users.fields.getByName("bio")
    if (bioField) {
      bioField.max = 1000
    }
    app.save(users)
  }
}, (app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    settings.createRule = '@request.auth.id != "" && user = @request.auth.id'
    settings.updateRule = 'user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id)'
    app.save(settings)
  }

  const users = app.findCollectionByNameOrId("users")
  if (users) {
    const avatarField = users.fields.getByName("avatar")
    if (avatarField) {
      avatarField.mimeTypes = [
        "image/jpeg",
        "image/png",
        "image/svg+xml",
        "image/gif",
        "image/webp"
      ]
    }
    const shortHandField = users.fields.getByName("shortHand")
    if (shortHandField) {
      shortHandField.max = 0
    }
    const bioField = users.fields.getByName("bio")
    if (bioField) {
      bioField.max = 0
    }
    app.save(users)
  }
})
