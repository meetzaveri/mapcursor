<p align="center">
    <img src="./src/assets/mapcursor-logo-original.svg" alt="Mapcursor" width="160" />
</p>

<p align="center">
    <strong>Draw and annotate on maps. Accessible to everyone.</strong><br />
    Sketch routes, areas and notes on a real map, right in the browser.
</p>

<p align="center">
    <a href="https://mapcursor.com">mapcursor.com</a> ·
    <a href="https://mapcursor.com/use-cases">Use cases</a> ·
    <a href="https://github.com/meetzaveri/mapcursor/issues">Issues</a>
</p>

![Mapcursor editing experience](./src/assets/home-page-hero.png)

## Why built mapcursor ?

I am building this as a side project since mid 2026. While I was working on [Craftbase](https://github.com/meetzaveri/craftbase), I thought: what if the same engine that draws
shapes on a whiteboard drew them on a map instead? The canvas, the drawing
tools and the scene graph could all stay. Only the surface underneath would
change, from a blank page to the real world.

That idea became [Mapcursor](https://mapcursor.com). The way I was targetting to serve to the audience was that it should be accessible by everyone and should be pretty straightforward to use for any kind of user or even expert cartographers out there.

AI Disclaimer: I mean this was only possible with help of coding agents because forking from craftbase, then getting the binding right, use mercator approach, and features on top of that, I can hardly ever work single-handedly on this.

## What you can do

| Tool         | What it's for                                         |
| ------------ | ----------------------------------------------------- |
| Point        | Drop a named pin                                      |
| Route        | Trace a line, optionally snapped to the road network  |
| Area         | Shade a neighbourhood, a zone or a site               |
| Radius       | A circle that keeps its real-world radius as you zoom |
| Pencil       | Freehand sketching over the map                       |
| Route pencil | Sketch roughly, get a route snapped to the roads      |
| Text         | Labels that stay readable at any zoom                 |
| Image        | Pin a photo where it was taken                        |

Around those tools:

- **Legend presets.** Define "Metro line" or "No vehicle lane" once, apply it
  to any feature, and the legend explains your map for you. Restyle the preset
  and every feature using it updates.
- **Custom properties** on any feature, defined once per map.
- **GeoJSON in and out.** Import a file from the menu or drop it on the map: its
  features become points, routes and areas you can edit, and their properties
  and basic colours come along. Export writes your points, routes, areas and
  radius circles back out as GeoJSON. Pencil, text and images aren't included.
- **Export** the view as PNG (basemap included), a selection as SVG, or the
  whole map as JSON you can import later.
- **Share** a link when you're ready. Until then, everything stays in your
  browser.

Some worked examples:
[transit corridors in Mumbai](https://mapcursor.com/use-cases/city-corridors)
and [a road trip with photos](https://mapcursor.com/use-cases/road-trip).

### What it isn't

Mapcursor is not an analysis tool. There's no geoprocessing, no projection to
choose (it's Web Mercator) and no shapefile import yet. If you need those, QGIS
is what you want. Mapcursor is for the step before or after
it: the quick sketch, the slide, the "here's what I mean" message.

## What's open sourced and what's not ?

This repository only has the frontend code. A frontend client still needs to authenticate (first time) with the backend server to register a user. Once user is registered on DB, it will send back the token. Then using that token (with certain expiry) you can basically use mapcursor even in offline mode (in case of internet disruptions).

But to run it locally or self hosting locally, you'll need to

- first get a carto API key
- run mapcursor backend
- run mapcursor hasura instance
- run mapcursor frontend (already open sourced)

In coming days I'll also make backend and hasura repo open source, so you can self host it on your own.

<!-- ## Running it locally

You'll need a current Node LTS and Yarn 1.

```bash
git clone https://github.com/meetzaveri/mapcursor.git
cd mapcursor
yarn
cp .envexample .env
yarn start            # http://localhost:5173
```

Drawing, local saving and export work without a backend. Share links and saved
maps need the GraphQL backend (Hasura + Postgres) from
[mapcursor-hasura](https://github.com/meetzaveri/mapcursor-hasura); follow its
README, then point `VITE_GRAPHQL_ENDPOINT` and `VITE_WS_GRAPHQL_ENDPOINT` at it.

| Command          | Does                                 |
| ---------------- | ------------------------------------ |
| `yarn build`     | Production build into `dist/`        |
| `yarn preview`   | Serve the production build           |
| `yarn typecheck` | `tsc --noEmit`                       |
| `yarn test`      | Unit tests (Vitest)                  |
| `yarn test:e2e`  | End-to-end tests (Playwright)        |
| `yarn codegen`   | Regenerate GraphQL types from Hasura | -->

## Status

I mostly work on it on weekends. Please expect rough edges.
Bug reports, ideas and "I tried to do X and couldn't" are all welcomed. You can
file an issue [here](https://github.com/meetzaveri/mapcursor/issues).

Pull requests are welcome too. For anything bigger than a bug fix, open an
issue first so we can talk it through before you spend your weekend on it.

## License

[MIT](./LICENSE)
