import * as THREE from 'three';
const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const curve = (pts, closed = false) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, z)), closed, 'centripetal');
const road = (name, width, pts, closed) => ({ name, width, closed: !!closed, curve: curve(pts, closed) });

// Ground roads. They cross the river only on the straight bridge lines z = -390, -30, 390.
export const streets = [
  road('waterfront', 12, [-600, -500, -390, -270, -150, -30, 90, 210, 300, 390, 480, 600].map(z => [14 * Math.sin(z / 150) + 95, z])),
  road('arterial', 14, [[-150, -390], [-90, -390], [0, -390], [90, -390], [160, -390], [245, -325], [275, -160], [255, 0], [272, 200], [245, 335], [160, 390], [90, 390], [0, 390], [-90, 390], [-170, 390], [-300, 375], [-355, 270], [-360, 150], [-375, 20], [-345, -90], [-330, -200], [-300, -320], [-230, -385]], true),
  road('cross', 10, [[-372, -5], [-290, -22], [-200, -30], [-90, -30], [0, -30], [95, -30]]),
  road('airport', 12, [[271, 185], [288, 199], [308, 200], [328, 200]]),
  road('rampWest', 10, [[-361, 165], [-330, 172], [-300, 200]]),
  road('rampEast', 10, [[235, -70], [243, -105], [273, -140]]),
  road('overpass', 12, [[245, -325], [212, -440], [205, -550], [230, -600], [260, -600], [340, -600], [420, -600], [500, -600], [580, -600], [610, -600], [650, -550], [615, -430], [540, -320], [530, -240]]),
  road('pondLoop', 10, [[530, -240], [530, -100], [530, 100], [535, 300], [610, 340], [700, 310], [730, 180], [730, -60], [715, -200], [620, -245]], true),
  road('home', 9, [[-180, -433], [-168, -405], [-135, -390]]),
  road('resume', 9, [[-480, -433], [-420, -415], [-350, -385], [-300, -320]]),
  road('university', 9, [[-420, -133], [-385, -112], [-345, -90]]),
  road('techPark', 9, [[-420, 347], [-385, 374], [-300, 375]]),
  road('business', 9, [[-180, 227], [-183, 300], [-170, 390]])
];

// Flyover: ground, start ramp, flat deck, end ramp, ground.
export const deckHeight = 14, rampLength = 150;
const plan = curve([[-300, 200], [-260, 280], [-160, 315], [-50, 308], [60, 305], [160, 292], [220, 240], [230, 170], [230, 60], [235, -70]]);
const total = plan.getLength();
export const route = new THREE.CatmullRomCurve3(plan.getSpacedPoints(200).map((p, i) => {
  const s = total * i / 200;
  return p.setY(deckHeight * THREE.MathUtils.smoothstep(Math.min(s, total - s), 0, rampLength));
}));
export const samples = route.getSpacedPoints(300);
export const nearRoute = (x, z) => samples.some(p => Math.hypot(p.x - x, p.z - z) < 34);

const paths = streets.map(r => ({ half: r.width / 2, pts: r.curve.getSpacedPoints(Math.ceil(r.curve.getLength() / 4)) }));
export const nearStreet = (x, z, pad) => paths.some(({ half, pts }) => pts.some(p => Math.hypot(p.x - x, p.z - z) < half + pad));
