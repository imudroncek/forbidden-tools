import type { RuinResult } from './ruinModel';

type Description = [string, string];

/** Look up a visual description without including rules or dice instructions. */
function describe(text: string, descriptions: Description[]): string | undefined {
    return descriptions.find(([prefix]) => text.toLowerCase().startsWith(prefix.toLowerCase()))?.[1];
}

const uncovering: Description[] = [
    ['Snow covering', 'wind-scoured snowdrifts expose the ruins'],
    ['The ice has shifted', 'fractured sheets of ice reveal the ruins'],
    ['Treasure hunters', 'excavated earth, disturbed rubble and abandoned digging tools'],
    ['Hot steam', 'a steaming fissure splits the frozen ground'],
    ['A monster', 'a breached wall and scattered masonry suggest a creature broke out'],
    ['A falling star', 'the ruins stand inside a rocky impact crater']
];
const ages: Description[] = [
    ['Since the curse', 'ancient weathered stone'], ['A couple of thousand', 'deeply eroded, timeworn masonry'],
    ['A couple of hundred', 'weathered and cracked stone'], ['A few years', 'recently exposed, weathered stone'],
    ['Just a couple', 'freshly exposed masonry with lingering ice']
];
const purposes: Description[] = [
    ['Settlement', 'an abandoned settlement'], ['Trade', 'a former trading site'], ['Outpost', 'a remote outpost'],
    ['Stronghold', 'a ruined fortified complex'], ['Education', 'a former scholarly complex'],
    ['Temple', 'a sacred complex'], ['Lair of a Monster', 'a former monster lair'], ['Grave', 'an ancient burial site']
];
const peculiarities: Description[] = [
    ['The floor is covered by corpses', 'fallen treasure hunters lying among rubble, shown non-graphically'],
    ['Several broken treasure', 'broken treasure chests'], ['The walls of the ruin', 'intact walls and surviving roof fragments'],
    ['A thick layer of black ash', 'black ash covering the ground'], ['The floor is made from stone', 'mirror-polished stone flooring'],
    ['The building stinks', 'signs of decay'], ['A beautiful stone basin', 'a carved stone basin filled with unfrozen water'],
    ['All buildings', 'cold mist curling around the buildings'], ['A gate to a hidden', 'a gate into a dark ice cavern'],
    ['The ruins are unstable', 'precarious walls and loose masonry'], ['The floor is a mosaic', 'a floor mosaic depicting an alien starry sky'],
    ['The floor is covered in snow roses', 'thorny snow roses growing through cracks'],
    ['The PCs feel observed', 'distant shadowy watchers'], ['The walls are covered by a mosaic', 'wall mosaics of elves kneeling before immense cosmic worm creatures'],
    ['An ice sculpture', 'an elaborate ice sculpture'], ['A crack in the floor', 'a fissure opening into an ice cave'],
    ['Skulls of various', 'a warning pile of skulls'], ['An abandoned campfire', 'a lonely burning campfire'],
    ['The ruins have served', 'abandoned camp debris, broken vessels and tools'],
    ['Each night', 'ghostly outlines of buildings and former inhabitants'], ['A pack of wolves', 'wolf tracks in the snow near the ruins'],
    ['Mystical symbols', 'mystical symbols carved into stone'], ['A terrible ritual', 'traces of an abandoned ritual site'],
    ['Lava bubbles', 'molten lava glowing in ground fissures'], ['A blizzard', 'a dense snowstorm'],
    ['At night, a single star', 'a lone star illuminating the ruins'], ['The walls are covered with symbols', 'dark painted sigils on walls'],
    ['D6 mummified', 'ancient mummified figures lying motionless, non-graphic'], ['Poisonous gas', 'low vapor drifting through floor cracks'],
    ['The walls are covered with black soot', 'soot-blackened walls'], ['A well containing', 'a stone well filled with pitch-black water'],
    ['An injured monster', 'the motionless remains of a creature, non-graphic'], ['Treasure hunters', 'treasure hunters exploring the rubble']
];
const buildings: Description[] = [
    ['Dwelling', 'a ruined dwelling'], ['Prison', 'a prison with stone cells and iron bars'],
    ['Forge', 'a forge with a cold hearth and rusted tools'], ['Store', 'a former store with empty shelves'],
    ['Artisans', 'an abandoned artisan workshop'], ['Scholars', 'a scholarly building with remnants of books and instruments'],
    ['Tavern', 'a ruined tavern or feast hall'], ['Barracks', 'a ruined military barracks'],
    ['Watchtower', 'a tall ruined watchtower'], ['Arena', 'an open stone arena'],
    ['Stable or Boathouse', 'a ruined stable or boathouse'], ["Sorcerer's Tower", 'a ruined tower decorated with arcane symbols'],
    ['Temple', 'a temple with weathered statues and strange worm-shaped reliefs'], ['Treasury', 'a fortified treasury']
];
const entrances: Description[] = [['One','one entrance'],['Two','two entrances'],['Three','three entrances'],['Four','four entrances'],['None','no visible entrance']];
const inhabitants = ['Hunter','Hermit','Outlaws','Wolfkin','Peddler','Dwarves','Treasure Hunters','Ghouls','Abyss Worm','Nanuik','Misgrown','Awakened Winter Elf','Stone Ravens','Drakewyrm','Demon','Wendigo','Frost dragon'];

/** Translate saved results into visible scene details. Unknown and mechanical text is deliberately omitted. */
export function createRuinPrompt(results: RuinResult[]): string {
    const property = (id: number) => results.find(result => result.kind === 'property' && result.sectionId === id)?.detail ?? [];
    const size = property(5)[0]?.toLowerCase();
    const purpose = describe(property(2)[0] ?? '', purposes) ?? 'an ancient ruin';
    const setting = [describe(property(0)[0] ?? '', uncovering), describe(property(1)[0] ?? '', ages)].filter(Boolean);
    const features = property(4).map(text => describe(text, peculiarities)).filter(Boolean);
    const structures = results.filter(result => result.kind === 'building').map(result => {
        const building = describe(result.detail[0] ?? '', buildings) ?? 'a ruined structure';
        const entry = result.detail.find(text => /^Entrances to the building\.?: /.test(text));
        const entrance = describe(entry?.split(': ')[1] ?? '', entrances);
        return building + (entrance ? ' with ' + entrance : '');
    });
    const creatures = results.flatMap(result => result.detail.map(text => text.replace(/^Inhabitants of the ruin\.?: /, '')))
        .filter(text => inhabitants.includes(text));
    const groups = [
        'Create an isometric monochrome ink illustration of ' + purpose + (size ? ' (' + size + ' scale)' : '') + ' in a bleak frozen landscape.',
        setting.length ? 'Terrain and condition: ' + setting.join('; ') + '.' : '',
        structures.length ? 'Depict these distinct buildings: ' + structures.join('; ') + '.' : '',
        features.length ? 'Visible details: ' + [...new Set(features)].join('; ') + '.' : '',
        creatures.length ? 'Inhabitants or signs of their presence: ' + [...new Set(creatures)].join(', ') + '.' : '',
        'Use a consistent 30-degree isometric perspective, upper-left lighting, irregular silhouettes, dense cross-hatching, deep black ink shadows and weathered masonry. Traditional engraving on pale paper, with snowy terrain fading into negative space. No grids, labels, floating island, decorative frame or text.'
    ];
    return groups.filter(Boolean).join('\n\n');
}

/** Copy the prompt. The caller reports failures so it can also offer manual copying. */
export function copyRuinPrompt(results: RuinResult[]): Promise<void> {
    return navigator.clipboard.writeText(createRuinPrompt(results));
}
