// Garment templates: a full starting setup for common cycling tops.
// Applying one keeps the body measurements and fabric library.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.templates = {
  raceJersey: { name: 'Race jersey', set: {
    garment: 'jersey', fit: 'race', sleeve: 'raglan', sleeveLength: 'short', zip: 'full', zipTwoWay: false, mainFabric: 'lycra', panels: {},
    hemFinish: 'elastic', sleeveHemFinish: 'raw', pockets: 3, collarHeight: 30, stormFlap: false, zipGarage: true, dropTail: 30 } },
  clubJersey: { name: 'Club jersey', set: {
    garment: 'jersey', fit: 'club', sleeve: 'setin', sleeveLength: 'short', zip: 'full', zipTwoWay: false, mainFabric: 'lycra', panels: {},
    hemFinish: 'band', sleeveHemFinish: 'band', pockets: 3, collarHeight: 35, stormFlap: false, zipGarage: true, dropTail: 30 } },
  windVest: { name: 'Wind vest (woven front, mesh back)', set: {
    garment: 'vest', fit: 'wind', zip: 'full', zipTwoWay: false, mainFabric: 'stretchWoven',
    panels: { front: [{ fabric: 'stretchWoven', attach: 'flat' }], back: [{ fabric: 'mesh', attach: 'flat' }], collar: [{ fabric: 'stretchWoven', attach: 'flat' }], pockets: [{ fabric: 'mesh', attach: 'flat' }], trim: [{ fabric: 'lycra', attach: 'flat' }] },
    armholeFinish: 'bound', hemFinish: 'elastic', pockets: 3, collarHeight: 35, cutIn: 15, armholeDrop: 15, stormFlap: false, zipGarage: true, dropTail: 40 } },
  insulatedVest: { name: 'Insulated vest (hardface + high-loft, Alpha style)', set: {
    garment: 'vest', fit: 'thermal', zip: 'full', zipTwoWay: true, mainFabric: 'alpha',
    panels: { front: [{ fabric: 'stretchWoven', attach: 'flat' }, { fabric: 'alpha', attach: 'flat' }], back: [{ fabric: 'alpha', attach: 'flat' }], collar: [{ fabric: 'alpha', attach: 'flat' }], trim: [{ fabric: 'lycra', attach: 'flat' }] },
    armholeFinish: 'bound', hemFinish: 'bound', pockets: 0, collarHeight: 40, cutIn: 10, armholeDrop: 20, stormFlap: false, zipGarage: true, dropTail: 30, sa: 6 } },
  thermalJacket: { name: 'Thermal jacket', set: {
    garment: 'thermal', fit: 'thermal', sleeve: 'setin', sleeveLength: 'long', zip: 'full', zipTwoWay: false, mainFabric: 'roubaix', panels: {},
    hemFinish: 'band', sleeveHemFinish: 'band', pockets: 3, collarHeight: 50, stormFlap: true, zipGarage: true, dropTail: 40 } }
};

BD.apparel.applyTemplate = function (ap, id) {
  const t = BD.apparel.templates[id];
  if (!t) return;
  Object.assign(ap, JSON.parse(JSON.stringify(t.set)), { handles: {} });
};
