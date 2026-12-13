/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    const textLimits = {
      color_primary: 16,
      color_accent: 16,
      color_background: 16,
      search_engine: 2048,
      fallback_url: 2048,
    }
    for (const [name, max] of Object.entries(textLimits)) {
      const field = settings.fields.getByName(name)
      if (field) field.max = max
    }

    const numberLimits = {
      latest_pin_count: 100,
      slide_interval: 3600,
      video_repeat_threshold: 60,
      video_repeat_count: 20,
      cache_ttl: 31536000,
    }
    for (const [name, max] of Object.entries(numberLimits)) {
      const field = settings.fields.getByName(name)
      if (field) field.max = max
    }

    app.save(settings)
  }
}, (app) => {
  const settings = app.findCollectionByNameOrId("flame_settings")
  if (settings) {
    for (const name of [
      "color_primary",
      "color_accent",
      "color_background",
      "search_engine",
      "fallback_url",
    ]) {
      const field = settings.fields.getByName(name)
      if (field) field.max = 0
    }

    for (const name of [
      "latest_pin_count",
      "slide_interval",
      "video_repeat_threshold",
      "video_repeat_count",
      "cache_ttl",
    ]) {
      const field = settings.fields.getByName(name)
      if (field) field.max = null
    }

    app.save(settings)
  }
})
