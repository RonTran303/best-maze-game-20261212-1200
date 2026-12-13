// LUMEN DEEP v2 — twelve flooded vaults under a drowned lighthouse.
// Hook, in one line: every corridor you chart stays lit on your map, but
// the waterline rises over the whole vault while you draw it — swim the
// currents, breathe at the air vents, and reach the gate before it closes.
export const W = 1280, H = 720;
// biome: palette family + the prop that grows on its walls.
// prop: kelp | coral | brass | coin | crystal | shelf | rust | glass | bone | shell | gear | lumen
export const VAULTS = [
  { name:'The Shallows',       cols:21, rows:15, guardians:1, keys:1, gems:8,  traps:3,  portals:1, vents:2, currents:2, water:150, hue:196, seed:1101, prop:'kelp',    relic:'Brass Compass',   note:'Learn the chart. The water is patient here.' },
  { name:'Bell Chamber',       cols:23, rows:15, guardians:1, keys:2, gems:10, traps:5,  portals:1, vents:2, currents:3, water:145, hue:210, seed:2202, prop:'brass',   relic:'Drowned Bell',    note:'A drowned bell still tolls for the slow.' },
  { name:'Kelp Galleries',     cols:25, rows:17, guardians:2, keys:2, gems:12, traps:6,  portals:2, vents:3, currents:4, water:140, hue:150, seed:3303, prop:'kelp',    relic:'Kelp Crown',      note:'Green halls, green shadows, two wardens.' },
  { name:'The Counting House', cols:27, rows:17, guardians:2, keys:3, gems:14, traps:8,  portals:2, vents:3, currents:4, water:135, hue:42,  seed:4404, prop:'coin',    relic:'Ledger of Tides', note:'Coins on the floor. Count your steps instead.' },
  { name:'Mirror Cistern',     cols:29, rows:19, guardians:2, keys:3, gems:16, traps:9,  portals:2, vents:3, currents:5, water:130, hue:265, seed:5505, prop:'crystal', relic:'Mirror Shard',    note:'Portals here remember where you entered.' },
  { name:'The Salt Library',   cols:31, rows:19, guardians:3, keys:3, gems:18, traps:11, portals:3, vents:4, currents:5, water:125, hue:180, seed:6606, prop:'shelf',   relic:'Salt Atlas',      note:'Every shelf is a wall. Every wall is a page.' },
  { name:'Engine of Tides',    cols:33, rows:21, guardians:3, keys:3, gems:20, traps:13, portals:3, vents:4, currents:7, water:120, hue:18,  seed:7707, prop:'rust',    relic:'Tide Piston',     note:'The pumps breathe in. The corridors narrow.' },
  { name:'The Glass Reef',     cols:35, rows:21, guardians:3, keys:3, gems:22, traps:15, portals:3, vents:4, currents:6, water:115, hue:320, seed:8808, prop:'glass',   relic:'Glass Heart',     note:'Beautiful, brittle, and patrolled.' },
  { name:"Warden's Spiral",    cols:37, rows:23, guardians:4, keys:3, gems:24, traps:17, portals:4, vents:5, currents:7, water:110, hue:230, seed:9909, prop:'bone',    relic:'Spiral Key',      note:'Four wardens walk one long spiral.' },
  { name:'The Sunken Choir',   cols:39, rows:23, guardians:4, keys:3, gems:26, traps:19, portals:4, vents:5, currents:8, water:105, hue:285, seed:10110,prop:'shell',   relic:'Choir Shell',     note:'Sing softly. The choir answers in footsteps.' },
  { name:'Vault of Hours',     cols:41, rows:25, guardians:5, keys:3, gems:28, traps:22, portals:4, vents:6, currents:8, water:100, hue:52,  seed:11111,prop:'gear',    relic:'Hour Hand',       note:'Time is stored here, and it is leaking.' },
  { name:'Lumen Deep',         cols:45, rows:27, guardians:6, keys:3, gems:34, traps:26, portals:5, vents:6, currents:10,water:95,  hue:200, seed:12121,prop:'lumen',   relic:'The Last Light',  note:'The last light is at the bottom. Take it up.' },
];
export const TIPS = [
  'Your chart (right) fills only where your lantern has been.',
  'A flare (Space) freezes wardens and lights a wide ring — 3 per vault.',
  'Air vents bubble +7s. Currents push you — ride them or dash across.',
  'Gems chain into combos. Keys are survival. The gate needs every key.',
  'Portals come in pairs of the same colour. One relic hides per vault.',
  'The waterline is your clock: when it reaches the top, the vault wins.',
];
export const WARDEN_KINDS = ['eel', 'shark', 'octopus'];
