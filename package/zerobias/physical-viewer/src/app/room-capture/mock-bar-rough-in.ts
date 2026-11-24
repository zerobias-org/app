/*
 * A blind rough-in of the mock bar: what Claude wrote from the bar's six mock photos alone (a fresh agent that never
 * saw mock-room.ts or the true layout), saved so "Load mock room → Restaurant bar" shows photos → rough-in → score
 * without a live model call. Regenerate it the same way if the bar scene or the rough-in instructions change.
 */
// prettier-ignore
export const MOCK_BAR_ROUGH_IN: unknown = {
  "room": {
    "name": "The Copper Tap (bar room)",
    "width": 25,
    "depth": 22,
    "height": 10
  },
  "openings": [
    {
      "type": "DOOR",
      "wall": "E",
      "offset": 16.5,
      "width": 3
    },
    {
      "type": "DOOR",
      "wall": "S",
      "offset": 1,
      "width": 3
    },
    {
      "type": "WINDOW",
      "wall": "S",
      "offset": 5.5,
      "width": 12
    }
  ],
  "items": [
    {
      "label": "Back bar shelving",
      "specId": "back-bar",
      "assetTag": null,
      "x": 12.5,
      "y": 0.75,
      "width": 10,
      "depth": 1.5,
      "height": 7,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        3,
        4,
        5
      ],
      "notes": "Centred on the north wall under the 'The Copper Tap' neon sign; photo 5 (straight-on) shows it centred between the side walls."
    },
    {
      "label": "Bar counter",
      "specId": "bar-counter",
      "assetTag": null,
      "x": 12.5,
      "y": 4.75,
      "width": 14,
      "depth": 2.5,
      "height": 3.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "notes": "Runs west-east parallel to the back bar, centred in the room; ~2 ft bartender aisle behind it (aisle width is the least certain part)."
    },
    {
      "label": "Bar stool 1 (west)",
      "specId": "bar-stool",
      "assetTag": null,
      "x": 6.6,
      "y": 6.8,
      "width": 1.4,
      "depth": 1.4,
      "height": 2.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        5
      ],
      "notes": "Five stools at ~2.9 ft spacing, measured from photo 5."
    },
    {
      "label": "Bar stool 2",
      "specId": "bar-stool",
      "assetTag": null,
      "x": 9.6,
      "y": 6.8,
      "width": 1.4,
      "depth": 1.4,
      "height": 2.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        5,
        6
      ],
      "notes": ""
    },
    {
      "label": "Bar stool 3 (centre)",
      "specId": "bar-stool",
      "assetTag": null,
      "x": 12.5,
      "y": 6.8,
      "width": 1.4,
      "depth": 1.4,
      "height": 2.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        5,
        6
      ],
      "notes": ""
    },
    {
      "label": "Bar stool 4",
      "specId": "bar-stool",
      "assetTag": null,
      "x": 15.4,
      "y": 6.8,
      "width": 1.4,
      "depth": 1.4,
      "height": 2.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        1,
        2,
        5,
        6
      ],
      "notes": ""
    },
    {
      "label": "Bar stool 5 (east)",
      "specId": "bar-stool",
      "assetTag": null,
      "x": 18.4,
      "y": 6.8,
      "width": 1.4,
      "depth": 1.4,
      "height": 2.6,
      "yaw": 0,
      "confidence": "high",
      "photos": [
        2,
        5,
        6
      ],
      "notes": ""
    },
    {
      "label": "POS terminal",
      "specId": "pos",
      "assetTag": null,
      "x": 7.8,
      "y": 4.4,
      "width": 1.1,
      "depth": 0.9,
      "height": 1.3,
      "yaw": 0,
      "confidence": "medium",
      "photos": [
        2,
        3,
        4,
        5
      ],
      "notes": "On the bar top toward the west end; screen faces the bartender side."
    },
    {
      "label": "Beer cooler",
      "specId": "beer-cooler",
      "assetTag": null,
      "x": 21.6,
      "y": 4.75,
      "width": 4,
      "depth": 2.2,
      "height": 3,
      "yaw": 0,
      "confidence": "low",
      "photos": [
        2,
        3,
        4,
        5
      ],
      "notes": "Glass-front fridge just past the east end of the bar, about in line with the counter. Its exact spot and the way its front faces are uncertain; it may instead be backed against the north wall in the NE corner."
    },
    {
      "label": "Wall TV",
      "specId": "tv",
      "assetTag": null,
      "x": 0.15,
      "y": 6,
      "width": 4,
      "depth": 0.3,
      "height": 2.4,
      "yaw": 270,
      "confidence": "medium",
      "photos": [
        2,
        4,
        5
      ],
      "notes": "Mounted high on the west wall, just south of the bar line, above the north booth. Shows a football match ('HOME 2 - 1 AWAY')."
    },
    {
      "label": "Pool table",
      "specId": "pool-table",
      "assetTag": null,
      "x": 20,
      "y": 13.5,
      "width": 8,
      "depth": 4.5,
      "height": 2.6,
      "yaw": 90,
      "confidence": "medium",
      "photos": [
        1,
        2,
        4,
        5,
        6
      ],
      "notes": "Long axis runs north-south (photo 6 shows three pockets along each long rail facing an east-looking camera); east half of the room, in front of the east exit door."
    },
    {
      "label": "Arcade cabinet",
      "specId": "arcade",
      "assetTag": null,
      "x": 23.7,
      "y": 20.6,
      "width": 2.4,
      "depth": 2.6,
      "height": 6,
      "yaw": 90,
      "confidence": "medium",
      "photos": [
        3,
        6
      ],
      "notes": "Blue cabinet with pink marquee, back to the east wall in the SE corner, just south of the exit door."
    },
    {
      "label": "Fire extinguisher",
      "specId": "extinguisher",
      "assetTag": null,
      "x": 24.75,
      "y": 15.5,
      "width": 0.6,
      "depth": 0.5,
      "height": 2,
      "yaw": 90,
      "confidence": "medium",
      "photos": [
        1,
        3,
        6
      ],
      "notes": "On the east wall just north of the exit door (under the EXIT sign)."
    },
    {
      "label": "Booth A (south, by windows)",
      "specId": "booth",
      "assetTag": null,
      "x": 10.5,
      "y": 19.75,
      "width": 4.5,
      "depth": 6,
      "height": 3.8,
      "yaw": 90,
      "confidence": "low",
      "photos": [
        1,
        2,
        3,
        5
      ],
      "notes": "Benches run north-south and face each other across the table; the south end sits against the south wall under the windows. Photo 5 was taken from its east bench."
    },
    {
      "label": "Booth B (west wall, under TV)",
      "specId": "booth",
      "assetTag": null,
      "x": 3,
      "y": 11.5,
      "width": 4.5,
      "depth": 6,
      "height": 3.8,
      "yaw": 90,
      "confidence": "low",
      "photos": [
        1,
        2,
        4
      ],
      "notes": "Benches also run north-south (wide bench backs seen from the east in photos 2 and 4); placed against the west wall below and south of the TV. Its position along the wall is a guess."
    },
    {
      "label": "High-top table 1",
      "specId": "high-top",
      "assetTag": null,
      "x": 10.5,
      "y": 13,
      "width": 2.5,
      "depth": 2.5,
      "height": 3.5,
      "yaw": 0,
      "confidence": "low",
      "photos": [
        1,
        3,
        4,
        6
      ],
      "notes": "Mid-room between the stools and booth A."
    },
    {
      "label": "High-top table 2",
      "specId": "high-top",
      "assetTag": null,
      "x": 15.5,
      "y": 16.5,
      "width": 2.5,
      "depth": 2.5,
      "height": 3.5,
      "yaw": 0,
      "confidence": "low",
      "photos": [
        1,
        2,
        3,
        4,
        6
      ],
      "notes": "Toward the windows, east of booth A. The two high-tops line up from the west camera in photo 3."
    }
  ],
  "caveats": [
    "The renders look wide-angle; I estimated focal length from the stool spacing and back-bar width in photo 5, so distances are rough (\u00b12 ft).",
    "Room size: width ~25 ft from photo 5 (back bar 10 ft vs. the visible north wall); depth ~22 ft from the east wall in photo 6 (EXIT door ~7 ft tall). Ceiling ~10 ft.",
    "There seem to be two doors: an EXIT door on the east wall near the SE corner (photos 1, 3, 6) and a second door on the south wall at its west end next to the windows (photo 4). The second one could be misread.",
    "Booth count (2) comes from four bench backs in photos 2 and 4. Both booths' placement is the weakest part of the layout. The benches clearly run north-south, so 'end against a wall' only holds for booth A.",
    "I could see two high-tops in each wide view, but they shift between photos; their positions are low-confidence. Photo 2 suggests one may be nearer the pool table's SW corner.",
    "Beer cooler: one glass-front low fridge at the east end of the bar. Photo 3 shows a similar box near the back-bar; I treated it as the same unit.",
    "No asset-tag stickers were legible in any photo.",
    "Skipped: pendant lamps, ceiling panels, the neon 'The Copper Tap' sign, the EXIT sign, beer taps and pool balls."
  ]
};
