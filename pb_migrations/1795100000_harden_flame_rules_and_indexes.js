/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    settings.updateRule = "user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id)"
    const hasUserIndex = settings.indexes.some((idx) => idx.includes("idx_flame_settings_user"))
    if (!hasUserIndex) {
      settings.indexes.push("CREATE UNIQUE INDEX `idx_flame_settings_user` ON `flame_settings` (`user`)")
    }
    app.save(settings)
  }

  const albums = app.findCollectionByNameOrId("flame_albums")
  if (albums) {
    albums.updateRule = "user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id)"
    app.save(albums)
  }
}, (app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    settings.updateRule = "user = @request.auth.id"
    settings.indexes = settings.indexes.filter((idx) => !idx.includes("idx_flame_settings_user"))
    app.save(settings)
  }

  const albums = app.findCollectionByNameOrId("flame_albums")
  if (albums) {
    albums.updateRule = "user = @request.auth.id"
    app.save(albums)
  }
})
