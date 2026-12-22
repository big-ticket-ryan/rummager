const { cpSync } = require('node:fs');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

/** Puts the map's label glyphs inside the Android app, where the map reads them as asset://glyphs. */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      cpSync(join(projectRoot, 'assets/glyphs'), join(platformProjectRoot, 'app/src/main/assets/glyphs'), { recursive: true });
      return mod;
    },
  ]);
