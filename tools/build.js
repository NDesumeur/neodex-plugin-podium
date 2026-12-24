// assemble src/ (et les morceaux utiles de Babylon.js) en un seul index.js, celui que NeoDex charge
//   node tools/build.js          (--watch pour reconstruire à chaque changement)
const esbuild = require('esbuild'), path = require('path');
const opts = { entryPoints: [path.join(__dirname, '..', 'src', 'main.js')], bundle: true, format: 'esm', minifyIdentifiers: true, minifySyntax: true, target: 'chrome120',   // retours à la ligne gardés : sur une seule ligne, le contrôle d'anglais de la signature lit les textes de travers
  loader: { '.css': 'text' }, outfile: path.join(__dirname, '..', 'index.js'), legalComments: 'eof', charset: 'utf8', logLevel: 'info',
  banner: { js: '// Zingi Sports : sports en 3D à deux pour NeoDex. Fichier assemblé par tools/build.js depuis src/ : ne pas le modifier à la main. Contient Babylon.js (licence Apache-2.0).' } };
process.argv.includes('--watch') ? esbuild.context(opts).then(c => c.watch()) : esbuild.build(opts).catch(() => { process.exitCode = 1; });
