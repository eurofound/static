// One trusted spherical Lambert azimuthal equal-area projection for catalogue
// SVG and Highcharts maps. GeoJSON remains in longitude/latitude coordinates.
const efMapProjection = Object.freeze({
  name: 'EurofoundLambertAzimuthalEqualArea',
  center: Object.freeze([9, 53.018]),
  rotation: Object.freeze([-9, -53.018, 0])
});

function efMapProject(point) {
  const radians = Math.PI / 180, [longitude, latitude] = point;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    throw Error('Map coordinates must be finite longitude/latitude values.');
  }
  const delta = (longitude - efMapProjection.center[0]) * radians;
  const phi = latitude * radians, phi0 = efMapProjection.center[1] * radians;
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
  const sinPhi0 = Math.sin(phi0), cosPhi0 = Math.cos(phi0);
  const denominator = 1 + sinPhi0 * sinPhi + cosPhi0 * cosPhi * Math.cos(delta);
  if (denominator < 1e-12) throw Error('Map coordinates reach the projection antipode.');
  const k = Math.sqrt(2 / denominator);
  // Native SVG uses positive down; Highcharts reverses this in its adapter.
  return [k * cosPhi * Math.sin(delta), -k * (cosPhi0 * sinPhi - sinPhi0 * cosPhi * Math.cos(delta))];
}

function efMapUnproject(point) {
  const [x, svgY] = point, y = -svgY, rho = Math.hypot(x, y);
  if (!Number.isFinite(rho) || rho > 2 + 1e-12) throw Error('Invalid projected map coordinate.');
  if (rho < 1e-12) return [...efMapProjection.center];
  const radians = Math.PI / 180, phi0 = efMapProjection.center[1] * radians;
  const angle = 2 * Math.asin(Math.min(1, rho / 2));
  const sinAngle = Math.sin(angle), cosAngle = Math.cos(angle);
  const phi = Math.asin(Math.max(-1, Math.min(1, cosAngle * Math.sin(phi0) + y * sinAngle * Math.cos(phi0) / rho)));
  const longitude = efMapProjection.center[0] + Math.atan2(x * sinAngle, rho * Math.cos(phi0) * cosAngle - y * Math.sin(phi0) * sinAngle) / radians;
  return [((longitude + 540) % 360) - 180, phi / radians];
}

function installEfMapProjection(Highcharts) {
  if (typeof Highcharts?.Projection?.add !== 'function') {
    throw Error('Highcharts Maps must load before creating the map view.');
  }
  // Highmaps measures projected coordinates in units of 100 km. Keep its
  // zoom/navigation scale while sharing exactly the SVG projection's shape.
  const unit = 63.78137;
  class EurofoundLambertAzimuthalEqualArea {
    forward(point) {
      const [x, y] = efMapProject(point);
      return [x * unit, -y * unit];
    }
    inverse(point) { return efMapUnproject([point[0] / unit, -point[1] / unit]); }
  }
  Highcharts.Projection.add(efMapProjection.name, EurofoundLambertAzimuthalEqualArea);
  // The fixed centre is already applied by forward/inverse. Do not rotate a
  // second time or pin a zoom: Highmaps fits the selected geometry on resize.
  return { projection: { name: efMapProjection.name }, padding: 12 };
}

function efMapClipGeometry(geojson, bounds = [-25, 34, 45, 72]) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)
      || bounds[0] >= bounds[2] || bounds[1] >= bounds[3]
      || bounds[0] < -180 || bounds[2] > 180 || bounds[1] < -90 || bounds[3] > 90) {
    throw Error('Invalid geographic extent.');
  }
  const clip = ring => {
    let points = ring.map(point => point.slice(0, 2));
    if (points.length > 1 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1]) points.pop();
    for (const [axis, edge, greater] of [[0, bounds[0], true], [0, bounds[2], false], [1, bounds[1], true], [1, bounds[3], false]]) {
      if (!points.length) break;
      const output = [], inside = point => greater ? point[axis] >= edge : point[axis] <= edge;
      let previous = points.at(-1), previousInside = inside(previous);
      for (const point of points) {
        const currentInside = inside(point);
        if (currentInside !== previousInside) {
          const t = (edge - previous[axis]) / (point[axis] - previous[axis]);
          const intersection = [previous[0] + t * (point[0] - previous[0]), previous[1] + t * (point[1] - previous[1])];
          intersection[axis] = edge;
          output.push(intersection);
        }
        if (currentInside) output.push(point);
        previous = point; previousInside = currentInside;
      }
      points = output;
    }
    if (points.length < 3 || Math.abs(points.reduce((area, point, index) => {
      const next = points[(index + 1) % points.length];
      return area + point[0] * next[1] - next[0] * point[1];
    }, 0)) < 1e-12) return [];
    const sampled = [];
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length];
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(next[0] - point[0]), Math.abs(next[1] - point[1])) / .25));
      for (let step = 0; step < steps; step += 1) {
        const t = step / steps;
        sampled.push([point[0] + t * (next[0] - point[0]), point[1] + t * (next[1] - point[1])]);
      }
    });
    sampled.push([...sampled[0]]);
    return sampled;
  };
  const features = [];
  for (const feature of geojson.features) {
    const polygons = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates
      : feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : [];
    const coordinates = [];
    for (const polygon of polygons) {
      const outer = clip(polygon[0] || []);
      if (outer.length) coordinates.push([outer, ...polygon.slice(1).map(clip).filter(hole => hole.length)]);
    }
    if (coordinates.length) features.push({ ...feature, geometry: { type: 'MultiPolygon', coordinates } });
  }
  return { ...geojson, features };
}

function efMapVisibleGeometry(geojson, rows = [], bounds) {
  const isTurkey = value => /^(?:TR(?:[A-Z0-9]{1,4})?|TUR|TURKEY|TÜRKIYE|TURKIYE)$/i.test(String(value ?? '').trim());
  const includeTurkey = rows.some(row => isTurkey(row.code ?? row.country ?? row.region ?? row.id));
  const selected = { ...geojson, features: geojson.features.filter(feature => includeTurkey || !isTurkey(
    feature.properties?.country ?? feature.properties?.CNTR_CODE ?? feature.properties?.id ?? feature.properties?.NUTS_ID ?? feature.id
  )) };
  const visible = efMapClipGeometry(selected, bounds);
  const id = feature => String(feature.properties?.['ef-code'] ?? feature.properties?.id ?? feature.properties?.NUTS_ID ?? feature.id).toUpperCase();
  const knownIds = new Set(selected.features.map(id)), visibleIds = new Set(visible.features.map(id));
  const offMap = rows.filter(row => {
    const code = String(row.code ?? row.region ?? row.country ?? row.id).toUpperCase();
    return row.value !== null && knownIds.has(code) && !visibleIds.has(code);
  });
  if (offMap.length) throw Error('Geography outside the map extent; add an inset or widen bounds: ' + offMap.map(row => row.code ?? row.region ?? row.country ?? row.id).join(', '));
  return visible;
}

// This same plain script is bundled by Vite and prepended to generated HTML.
// Exposing a small namespace avoids maintaining another projection formula.
globalThis.efMapProjectionTools = Object.freeze({
  project: efMapProject, unproject: efMapUnproject, projection: efMapProjection,
  highchartsMapView: installEfMapProjection, visibleGeometry: efMapVisibleGeometry, clipGeometry: efMapClipGeometry
});
