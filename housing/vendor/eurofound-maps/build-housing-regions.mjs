// Usage: node build-housing-regions.mjs <eurofound-dashboards checkout>
// The checkout must be at 82aee94f2bfcfcb51276b0da6892758cfe429b5c.
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
if(!process.argv[2])throw Error('Provide the pinned eurofound-dashboards checkout path.');
const {chartMapAssets}=await import(pathToFileURL(resolve(process.argv[2],'web/scripts/chart-map-assets.mjs')));
const assets=await chartMapAssets(), ids=["AL0", "AT1", "AT2", "AT3", "BE1", "BE2", "BE3", "BG3", "BG4", "CH0", "CY0", "CZ01", "CZ02", "CZ03", "CZ04", "CZ05", "CZ06", "CZ07", "CZ08", "DE1", "DE2", "DE3", "DE4", "DE5", "DE6", "DE7", "DE8", "DE9", "DEA", "DEB", "DEC", "DED", "DEE", "DEF", "DEG", "DK0", "EE0", "EL3", "EL4", "EL5", "EL6", "ES11", "ES12", "ES13", "ES21", "ES22", "ES23", "ES24", "ES30", "ES41", "ES42", "ES43", "ES51", "ES52", "ES53", "ES61", "ES62", "ES63", "ES64", "ES70", "FI19", "FI1B", "FI1C", "FI1D", "FI20", "FR1", "FRB", "FRC", "FRD", "FRE", "FRF", "FRG", "FRH", "FRI", "FRJ", "FRK", "FRL", "FRM", "HR0", "HU1", "HU2", "HU3", "IE0", "IS0", "ITC", "ITF", "ITG", "ITH", "ITI", "LI0", "LT0", "LU0", "LV0", "ME0", "MK0", "MT0", "NL1", "NL2", "NL3", "NL4", "NO0", "PL2", "PL4", "PL5", "PL6", "PL7", "PL8", "PL9", "PT11", "PT15", "PT16", "PT17", "PT18", "PT20", "PT30", "RO1", "RO2", "RO3", "RO4", "RS1", "RS2", "SE1", "SE2", "SE3", "SI0", "SK0", "UKC", "UKD", "UKE", "UKF", "UKG", "UKH", "UKI", "UKJ", "UKK", "UKL", "UKM", "UKN"];
const features=new Map([1,2].flatMap(level=>assets[`nuts${level}-2021`].geojson.features).map(f=>[f.properties.id,f]));
if(ids.some(id=>!features.has(id)))throw Error('Missing region');
const regions=ids.map(id=>features.get(id)), countries=new Set(regions.map(f=>f.properties.country));
const country=assets.europe;
const asset={...assets['nuts1-2021'],id:'housing-nuts-2021',nutsLevel:'mixed 1/2',geojson:{type:'FeatureCollection',features:regions},
 contextGeojson:{type:'FeatureCollection',features:country.geojson.features.filter(f=>!countries.has(f.properties.id)).map(f=>({...f,properties:{...f.properties,contextOnly:true,country:f.properties.id}}))},
 bounds:country.bounds,viewportBounds:country.viewportBounds,
 source:'Eurostat/GISCO NUTS 2021. Exact NUTS1/NUTS2 codes retained from the published housing regional map and dataset; no parent-to-child value substitution.',
 componentSources:[1,2].map(n=>({id:`nuts${n}-2021`,sourceSha256:assets[`nuts${n}-2021`].sourceSha256,sourceURL:assets[`nuts${n}-2021`].sourceURL,insetGeometry:assets[`nuts${n}-2021`].insetGeometry}))};
// Mixed-level provenance is recorded per component, not as one NUTS1 source.
delete asset.sourceURL;delete asset.sourceSha256;delete asset.insetGeometry;
await writeFile(new URL('./housing-nuts-2021.json',import.meta.url),JSON.stringify(asset));
console.log({regions:regions.length,context:asset.contextGeojson.features.length,bytes:JSON.stringify(asset).length});
