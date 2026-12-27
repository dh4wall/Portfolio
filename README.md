Needs Node.js.

    npm install
    npm run dev
    npm run build

Edit your details in src/config.js. The built site is in dist/. Debug overlay: ` key or the settings menu.

## Assets (all optional)

Compress a model before adding it:

    gltfpack -i raw.glb -o public/models/plane.glb -c -tw

`-tw` needs a gltfpack build with WebP support (the native release binary). The nose should face -Z. Optional nodes `propeller`, `aileron_l`, `aileron_r`, `elevator`, `rudder` and `gear` are animated. Give each control surface its pivot on the hinge line.

Textures go in public/textures/ as `asphalt_`, `grass_` or `concrete_` plus `albedo.webp`, `roughness.webp` or `normal.webp`, 512 to 1024 px, tileable.

Models and textures are cached for a year. After replacing any of them, change ASSET_VERSION in src/config.js.

## Optional assets
After adding a file to `public/models/` or `public/textures/`, list its path in `OPTIONAL_ASSETS` in `src/config.js`, or it will not load.
