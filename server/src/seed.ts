import { PERSONAS } from './auth.js';
import type { NewReportInput, TraceService } from './services.js';
import type { Store } from './store/store.js';
import type { User } from './domain/types.js';

const DESK: User = PERSONAS.desk;
const MEERA = PERSONAS.meera;
const RAVI = PERSONAS.ravi;
const AANYA = PERSONAS.aanya;

const H = 3_600_000;
const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();

/** Fictional demo answers, shown to judges only for demo data so they can complete the private verification. */
export const DEMO_HINTS: Record<string, Record<string, string>> = {};

interface SeedItem { user: User; input: NewReportInput; hintKey?: string }

const ITEMS: SeedItem[] = [
  // The "Try demo" case: Aanya's AirPods (lost) and Ravi's find (found). Matched at seed time.
  { user: RAVI, hintKey: 'airpods', input: { type: 'found', category: 'electronics', title: 'White earbuds in a green case', description: 'Wireless earbuds in a sage green silicone case with a small carabiner, left on a cafeteria table near the window.', zoneId: 'cafeteria', exactLocation: 'Window table 4, Central Cafeteria', timeFrom: at(3), timeTo: at(2.5), attributes: { colour: 'white', brand: 'Apple AirPods Pro', material: 'silicone case', marks: ['sage green case', 'carabiner clip'] }, privateAnswers: { case: 'Sage green silicone case with a black carabiner clip', marks: 'Small letter A drawn in marker inside the lid', accessory: 'No cable, medium ear tips' } } },
  { user: AANYA, input: { type: 'lost', category: 'electronics', title: 'AirPods Pro with green case', description: 'Lost my AirPods Pro in a light green silicone case with a clip. I was having lunch in the cafeteria.', zoneId: 'cafeteria', timeFrom: at(4), timeTo: at(2.8), attributes: { colour: 'white', brand: 'Apple AirPods Pro', material: 'silicone case', marks: ['green case', 'clip'] } } },
  // Live demo target: Ravi's found backpack. Aanya reports it live during the demo.
  { user: RAVI, hintKey: 'backpack', input: { type: 'found', category: 'bag', title: 'Navy Wildcraft backpack', description: 'Navy blue Wildcraft backpack with a front zip pocket, left under a reading table.', zoneId: 'library', exactLocation: 'Library Block, 2nd floor reading room, table 12', timeFrom: at(1.5), timeTo: at(1.2), attributes: { colour: 'navy', brand: 'Wildcraft', material: 'polyester', marks: ['front zip pocket', 'small keychain'] }, privateAnswers: { contents: 'A blue spiral notebook and a steel water bottle', keychain: 'Tiny Eiffel Tower keychain', damage: 'Small tear near the left strap' } } },
  // Other realistic sample reports.
  { user: DESK, input: { type: 'found', category: 'id_card', title: 'Student ID card with red lanyard', description: 'College ID card on a red lanyard, found at the bus bay bench.', zoneId: 'bus-bay', timeFrom: at(26), timeTo: at(25), attributes: { colour: 'red', marks: ['red lanyard'] }, privateAnswers: { lanyard: 'Red lanyard with white text', dept: 'Mechanical Engineering', extra: 'Library card behind it' } } },
  { user: MEERA, input: { type: 'found', category: 'keys', title: 'Keys with a rubber duck keychain', description: 'Three keys on a ring with a yellow rubber duck keychain, near the badminton courts.', zoneId: 'sports', timeFrom: at(6), timeTo: at(5), attributes: { colour: 'yellow', marks: ['rubber duck keychain'] }, privateAnswers: { count: 'Three keys and a small bottle opener', keychain: 'Yellow rubber duck', tag: 'One key has a blue cap' } } },
  { user: DESK, input: { type: 'found', category: 'book', title: 'Engineering Mathematics textbook', description: 'B.S. Grewal Engineering Mathematics, brown paper cover, found in Auditorium row F.', zoneId: 'auditorium', timeFrom: at(30), timeTo: at(29), attributes: { colour: 'brown', brand: 'Khanna Publishers', marks: ['brown paper cover'] }, privateAnswers: { notes: 'Yellow highlights in chapter 3', cover: 'Brown paper cover', bookmark: 'A bus ticket as bookmark' } } },
  { user: MEERA, input: { type: 'lost', category: 'wallet', title: 'Black leather wallet', description: 'Black leather bifold wallet with a metro card inside. Probably dropped near the main gate parking.', zoneId: 'main-gate', timeFrom: at(20), timeTo: at(18), attributes: { colour: 'black', material: 'leather', marks: ['bifold'] } } },
  { user: DESK, input: { type: 'found', category: 'accessory', title: 'Silver analog wristwatch', description: 'Silver Titan wristwatch with a blue dial, found in the Academic Block A washroom corridor.', zoneId: 'academic-a', timeFrom: at(8), timeTo: at(7), attributes: { colour: 'silver', brand: 'Titan', material: 'metal', marks: ['blue dial'] }, privateAnswers: { look: 'Silver metal strap, blue dial, date window', marks: 'Scratch on the glass at 3 o clock', packaging: 'No box' } } },
  { user: RAVI, input: { type: 'lost', category: 'laptop', title: 'Grey Dell laptop in black sleeve', description: 'Dell Inspiron 15 in a black neoprene sleeve, maybe left in Academic Block B lab 204.', zoneId: 'academic-b', timeFrom: at(50), timeTo: at(48), attributes: { colour: 'grey', brand: 'Dell', material: 'neoprene sleeve', marks: ['black sleeve'] } } },
  { user: DESK, input: { type: 'found', category: 'phone', title: 'Phone in clear case with pressed flower', description: 'Smartphone in a clear case with a pressed flower inside, found at North Hostels mess.', zoneId: 'hostel-north', timeFrom: at(10), timeTo: at(9), attributes: { colour: 'black', marks: ['clear case', 'pressed flower'] }, privateAnswers: { case: 'Clear case with a pressed purple flower', wallpaper: 'A beach at sunset', damage: 'Crack on the bottom right corner' } } },
  { user: MEERA, input: { type: 'lost', category: 'other', title: 'Steel water bottle with stickers', description: 'Milton steel bottle, 1 litre, covered with travel stickers. Lost near South Hostels.', zoneId: 'hostel-south', timeFrom: at(14), timeTo: at(12), attributes: { colour: 'silver', brand: 'Milton', material: 'steel', marks: ['travel stickers'] } } },
];

/** Demo reports at the non-campus demo places (event and public space). Added even when older data exists. */
const EXTRA_ITEMS: SeedItem[] = [
  { user: DESK, input: { type: 'found', category: 'accessory', placeId: 'riverside-fest', heldAt: 'fest-help', title: 'Denim jacket with band patches', description: 'Light blue denim jacket with sewn-on band patches, found near the Main Stage barrier.', zoneId: 'fest-main-stage', timeFrom: at(20), timeTo: at(19), attributes: { colour: 'light blue', material: 'denim', marks: ['band patches'] }, privateAnswers: { look: 'Patch of a red guitar on the back', marks: 'Missing top button', packaging: 'Festival wristband in the pocket' } } },
  { user: RAVI, input: { type: 'found', category: 'phone', placeId: 'riverside-fest', title: 'Phone in a black card-slot case', description: 'Smartphone in a black silicone case with a card slot, found on a Food Court bench.', zoneId: 'fest-food', exactLocation: 'Bench next to the dosa stall', timeFrom: at(9), timeTo: at(8.5), attributes: { colour: 'black', marks: ['card slot case'] }, privateAnswers: { case: 'Black silicone case with a metro card in the slot', wallpaper: 'A golden retriever on a beach', damage: 'Small crack top left of the screen' } } },
  { user: MEERA, input: { type: 'lost', category: 'phone', placeId: 'riverside-fest', title: 'Black phone, lost at the food court', description: 'My phone in a black case with a card holder. Lost it while eating at the Food Court.', zoneId: 'fest-food', timeFrom: at(10), timeTo: at(8), attributes: { colour: 'black', marks: ['card holder case'] } } },
  { user: AANYA, input: { type: 'found', category: 'other', placeId: 'lakeside-park', title: 'Red kids’ water bottle', description: 'Small red plastic water bottle with a cartoon sticker, found by the play area swings.', zoneId: 'park-play', timeFrom: at(5), timeTo: at(4), attributes: { colour: 'red', marks: ['cartoon sticker'] }, privateAnswers: { look: 'Sticker of a blue elephant', marks: 'Name label starting with K', packaging: 'Straw lid' } } },
];

async function seedExtras(store: Store, service: TraceService) {
  const all = await store.list('reports', (r) => r.demo);
  const created: Record<string, string> = {};
  for (const item of EXTRA_ITEMS) {
    if (all.some((r) => r.title === item.input.title)) continue;
    const { report } = await service.createReport(item.user, item.input, { demo: true, skipMatching: true, createdAt: item.input.timeTo });
    created[item.input.title] = report.id;
  }
  // The "uncertain claim" path: a strong-looking AI lead, but the claimant's answers don't fit and the finder declines.
  const lostId = created['Black phone, lost at the food court'];
  if (lostId) {
    const lost = (await store.get('reports', lostId))!;
    const [m] = await service.runMatching(lost);
    if (m) {
      const v = await service.claim(MEERA, m.id);
      await service.answer(MEERA, v.id, { case: 'Black case with a card holder', wallpaper: 'Mountains at sunrise', damage: "I don't know" });
      await service.decide(RAVI, v.id, 'decline');
    }
  }
}

export async function seedIfEmpty(store: Store, service: TraceService) {
  const existing = await store.list('reports');
  if (existing.length > 0) {
    await seedExtras(store, service);
    // Rebuild hints for already-seeded data (e.g. Firestore after a restart).
    for (const r of existing.filter((x) => x.demo)) {
      const item = ITEMS.find((i) => i.hintKey && i.input.title === r.title);
      if (item?.input.privateAnswers) DEMO_HINTS[r.id] = item.input.privateAnswers;
    }
    return false;
  }
  for (const item of ITEMS) {
    // Seed with confirmed attributes and rule-based matching only, so boot needs no AI calls.
    const { report } = await service.createReport(item.user, item.input, { demo: true, skipMatching: true, createdAt: item.input.timeTo });
    if (item.hintKey && item.input.privateAnswers) DEMO_HINTS[report.id] = item.input.privateAnswers;
  }
  const lostAirpods = (await store.list('reports', (r) => r.demo && r.title === 'AirPods Pro with green case'))[0];
  if (lostAirpods) await service.runMatching(lostAirpods);
  await seedExtras(store, service);
  return true;
}
