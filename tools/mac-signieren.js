// TAGGO – Mac-Programm "ad-hoc" signieren (läuft beim Bauen, nur auf dem Mac)
// Ohne Signatur startet ein Programm auf Macs mit Apple-Chip gar nicht. Eine echte Apple-Signatur
// braucht ein kostenpflichtiges Apple-Entwicklerkonto; die Ad-hoc-Signatur reicht, damit TAGGO läuft
// (beim ersten Start muss man es einmal in den Systemeinstellungen erlauben).
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, context.packager.appInfo.productFilename + '.app');
  console.log('  Ad-hoc-Signatur: ' + app);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};
