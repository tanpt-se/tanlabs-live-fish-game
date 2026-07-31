# Spine Fish Pipeline

The game uses `@esotericsoftware/spine-phaser` 4.1. Export fish assets from a
matching Spine Editor 4.1 project. Production use requires a valid Spine
license.

Generated source art is stored in `assets/source/spine-fish`. Runtime stage PNGs
are stored in `apps/game/public/assets/spine/fish/stages` and are the active
Phaser fallback until the rigged Spine export is enabled.

## Runtime files

Place the exported files in:

```text
apps/game/public/assets/spine/fish/
├── fish.json
├── fish.atlas
└── fish.png
```

Copy `apps/game/.env.example` to `apps/game/.env.local`. The configured base URL
must contain `fish.json` and `fish.atlas`; atlas page images are resolved from
the atlas file.

If the environment variable or files are absent, the game keeps using the
procedural Phaser fish renderer.

## Skeleton contract

The setup pose faces right along the positive X axis. Keep the skeleton origin
at the body center and use this minimum bone hierarchy:

```text
root
└── body
    ├── head
    ├── tail-1
    │   └── tail-2
    │       └── tail-fin
    ├── dorsal-fin
    ├── pectoral-fin
    ├── eye
    └── mouth
```

Weight the body mesh across `body`, `tail-1`, and `tail-2`. Keep the head mostly
rigid. Use separate meshes for fins so their motion can overlap the body
animation.

## Required animations

- `idle`: breathing, eye movement, and subtle fin motion.
- `swim`: continuous body wave from head to tail.
- `dash`: faster wave with fins pulled back.
- `eat`: short mouth and head action that returns cleanly to swim.

The runtime falls back to `swim`, then `idle`, if an optional animation is
missing. Animation mixing is set to 160 ms.

## Required skins

- `stage-0`
- `stage-1`
- `stage-2`
- `stage-3`
- `stage-4`

Keep attachment names consistent across skins. Skins may change texture,
silhouette, fins, glow, and accessories without changing gameplay hitboxes.

## Export checklist

1. Export JSON data using Spine 4.1.
2. Export a single texture atlas with premultiplied alpha enabled.
3. Use polygon packing and whitespace stripping.
4. Keep maximum atlas dimensions at 2048×2048.
5. Test all transitions: idle→swim, swim→dash, dash→swim, swim→eat.
6. Check stage skins at the smallest and largest in-game fish size.
