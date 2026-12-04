/*
 * A blind rough-in of the mock room: what Claude wrote from the six mock photos alone (a fresh agent that never saw
 * mock-room.ts or the true layout), saved so "Load mock room" can show the whole flow — photos → rough-in → score —
 * without a live model call. Regenerate it the same way if the mock room or the rough-in instructions change.
 */
// prettier-ignore
export const MOCK_ROUGH_IN = {
  "room": {
    "name": "Patient room (BED-0412)",
    "width": 15.0,
    "depth": 16.0,
    "height": 9.0
  },
  "openings": [
    {
      "type": "WINDOW",
      "wall": "E",
      "offset": 3.1,
      "width": 7.5
    },
    {
      "type": "DOOR",
      "wall": "S",
      "offset": 11.9,
      "width": 3.0
    }
  ],
  "items": [
    {
      "label": "Patient bed",
      "specId": "bed",
      "assetTag": "BED-0412",
      "x": 7.6,
      "y": 3.75,
      "width": 3.3,
      "depth": 7.5,
      "height": 2.5,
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
      "notes": "Head against headwall panel, centred on north wall; tag on footboard."
    },
    {
      "label": "Patient monitor (wall-mounted on headwall)",
      "specId": "monitor",
      "assetTag": null,
      "x": 4.8,
      "y": 0.35,
      "width": 1.2,
      "depth": 0.7,
      "height": 1.0,
      "yaw": 0,
      "confidence": "medium",
      "photos": [
        1,
        2,
        5
      ],
      "notes": "Mounted high on the headwall panel, west of bed centre."
    },
    {
      "label": "IV pump on pole",
      "specId": "iv-pump",
      "assetTag": "IVP-2207",
      "x": 10.3,
      "y": 2.6,
      "width": 1.8,
      "depth": 1.8,
      "height": 6.0,
      "yaw": 0,
      "confidence": "medium",
      "photos": [
        1,
        2,
        4,
        5,
        6
      ],
      "notes": "Free-standing at the east side of the bed head. Asset tag sticker is tiny; reading IVP-2207 is uncertain."
    },
    {
      "label": "Overbed table",
      "specId": "overbed-table",
      "assetTag": null,
      "x": 7.8,
      "y": 6.6,
      "width": 3.0,
      "depth": 1.3,
      "height": 3.0,
      "yaw": 0,
      "confidence": "medium",
      "photos": [
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "notes": "Spans the bed around mid-length; column/base on the east side of the bed."
    },
    {
      "label": "Patient recliner",
      "specId": "recliner",
      "assetTag": null,
      "x": 13.5,
      "y": 5.6,
      "width": 2.6,
      "depth": 3.0,
      "height": 3.6,
      "yaw": 90,
      "confidence": "medium",
      "photos": [
        1,
        2,
        3,
        5,
        6
      ],
      "notes": "Back against east wall under north half of window, facing west toward bed."
    },
    {
      "label": "Guest chair",
      "specId": "guest-chair",
      "assetTag": null,
      "x": 14.0,
      "y": 10.0,
      "width": 2.0,
      "depth": 2.0,
      "height": 3.0,
      "yaw": 90,
      "confidence": "medium",
      "photos": [
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "notes": "Against east wall under south end of window, facing west."
    },
    {
      "label": "Supply cabinet (3-drawer)",
      "specId": "cabinet",
      "assetTag": null,
      "x": 0.75,
      "y": 11.5,
      "width": 3.0,
      "depth": 1.5,
      "height": 3.0,
      "yaw": 270,
      "confidence": "low",
      "photos": [
        1,
        2,
        3,
        4,
        5
      ],
      "notes": "Against west wall, drawers facing east; north-south position estimates ranged ~9.5-12.5 ft across photos."
    },
    {
      "label": "Hand-wash sink (mirror and dispensers above)",
      "specId": "sink",
      "assetTag": null,
      "x": 6.2,
      "y": 15.15,
      "width": 2.0,
      "depth": 1.7,
      "height": 3.0,
      "yaw": 180,
      "confidence": "medium",
      "photos": [
        3,
        4
      ],
      "notes": "Wall sink on south wall, west of the door."
    },
    {
      "label": "Sharps container",
      "specId": "sharps",
      "assetTag": null,
      "x": 8.2,
      "y": 15.75,
      "width": 1.0,
      "depth": 0.5,
      "height": 1.3,
      "yaw": 180,
      "confidence": "medium",
      "photos": [
        3,
        4
      ],
      "notes": "Red wall box on south wall, just east of the sink, between sink and door."
    }
  ],
  "caveats": [
    "Scale derived from bed width/length, the ~9 ft wall height and ~2 ft floor tiles; room size likely within +/-1 ft (width measured 14.8-15.2, depth ~16).",
    "Cabinet north-south position is the least certain item (photo 5 suggested ~9.5 ft, photos 1 and 4 ~12-12.5 ft).",
    "Door appears to sit almost in the SE corner of the south wall; its width (~3 ft) may be underestimated.",
    "Headwall panel (approx. 8 ft wide, with gas outlets) is a wall finish, not listed as an item; mirror and paper dispensers above the sink skipped.",
    "IV pump asset tag text is too small to read reliably; BED-0412 is clearly legible.",
    "No ventilator seen."
  ]
};
