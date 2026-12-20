// Downloads the OpenStreetMap features around the stadium from the Overpass
// API into a raw JSON file. Run once: node scripts/osm-fetch.mjs <out.json>
// Data © OpenStreetMap contributors, ODbL.
import { writeFile } from 'node:fs/promises'

const [lat, lon] = process.argv.includes('--boca') ? [-34.63561, -58.3648] : [-34.5453, -58.4498]
const dLat = 0.0125, dLon = 0.0155 // ≈ 1.4 km each way
const bbox = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].join(',')
const query = `[out:json][timeout:120];
(
  way[highway](${bbox});
  way[building](${bbox});
  relation[building](${bbox});
  way[leisure](${bbox});
  way[landuse](${bbox});
  way[natural](${bbox});
  relation[natural=water](${bbox});
  way[waterway](${bbox});
  way[railway](${bbox});
  node[natural=tree](${bbox});
  way[amenity=parking](${bbox});
);
out body geom;`

const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'stadium-viewer-build/1.0' },
  body: 'data=' + encodeURIComponent(query),
})
if (!response.ok) throw new Error(response.status + ' ' + await response.text())
const text = await response.text()
await writeFile(process.argv[2], text)
const data = JSON.parse(text)
console.log('elements', data.elements.length)
