/**
 * Geometry definitions for Delhi traffic lanes (Connaught Place area)
 */

export const DELHI_ROADS = [
  {
    id: 'radial_1', // Minto Road area
    name: 'Minto Road Radial',
    points: [
      [77.2215, 28.6328],
      [77.2250, 28.6328]
    ]
  },
  {
    id: 'radial_2', // Barakhamba Road
    name: 'Barakhamba Road',
    points: [
      [77.2210, 28.6310],
      [77.2250, 28.6290]
    ]
  },
  {
    id: 'inner_circle',
    name: 'Inner Circle',
    isCircular: true,
    center: [77.2195, 28.6328],
    radius: 0.0015 // approximate in degrees for demo
  }
];

export const getLaneOffset = (lngLat, bearing, offsetMeters) => {
  // Simple approximation: 1 degree latitude ~= 111km, 1 degree longitude ~= 111km * cos(lat)
  const lat = lngLat[1] * (Math.PI / 180);
  const mToDegLat = 1 / 111000;
  const mToDegLng = 1 / (111000 * Math.cos(lat));

  const perpBearing = bearing + 90;
  const angle = perpBearing * (Math.PI / 180);

  return [
    lngLat[0] + offsetMeters * mToDegLng * Math.cos(angle),
    lngLat[1] + offsetMeters * mToDegLat * Math.sin(angle)
  ];
};
