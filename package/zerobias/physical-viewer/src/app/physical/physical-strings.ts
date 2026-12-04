import { Pipe, PipeTransform } from '@angular/core';

/*
 * The viewer's English strings, keyed like the portal's i18n (`Generic.PhysicalViewer.*`) so the legend / theme /
 * layer code that builds keys at runtime ports unchanged. This app ships no i18n dictionary; `pvText` looks a key up
 * here and falls back to the key itself.
 */
export const PHYSICAL_STRINGS: Record<string, string> = {
  "Generic.AuditGraph": "AuditGraph",
  "Generic.Close": "Close",
  "Generic.Collapse": "Collapse",
  "Generic.Details": "Details",
  "Generic.Expand": "Expand",
  "Generic.Legend": "Legend",
  "Generic.PhysicalViewer.Category.PhysicalAsset": "Assets",
  "Generic.PhysicalViewer.Category.PhysicalObject": "Objects",
  "Generic.PhysicalViewer.Category.PhysicalOpening": "Openings",
  "Generic.PhysicalViewer.Category.PhysicalSpace": "Spaces",
  "Generic.PhysicalViewer.Category.SecurityDevice": "Security devices",
  "Generic.PhysicalViewer.Chooser.AuditGraphDescription": "The object's data, versions and links in the AuditGraph.",
  "Generic.PhysicalViewer.Chooser.PhysicalDescription": "The floor plan the object is on, in 2D or 3D, with the object highlighted.",
  "Generic.PhysicalViewer.Chooser.PhysicalTitle": "Physical Space",
  "Generic.PhysicalViewer.Chooser.Subtitle": "This object is part of a physical space. How would you like to view it?",
  "Generic.PhysicalViewer.Chooser.Title": "Open {{name}}",
  "Generic.PhysicalViewer.Controls.Click": "Click to select",
  "Generic.PhysicalViewer.Controls.DoubleClick": "Double-click to focus",
  "Generic.PhysicalViewer.Controls.Pan2D": "Drag to pan",
  "Generic.PhysicalViewer.Controls.Pan3D": "Right-drag to pan",
  "Generic.PhysicalViewer.Controls.Rotate3D": "Drag to rotate",
  "Generic.PhysicalViewer.Controls.Zoom": "Scroll to zoom",
  "Generic.PhysicalViewer.FitView": "Fit to view",
  "Generic.PhysicalViewer.FloorCount": "{{count}} floors",
  "Generic.PhysicalViewer.HideDrawing": "Hide drawing",
  "Generic.PhysicalViewer.Layer.assets": "Assets",
  "Generic.PhysicalViewer.Layer.coverage": "Coverage",
  "Generic.PhysicalViewer.Layer.devices": "Devices",
  "Generic.PhysicalViewer.Layer.drawing": "Drawing",
  "Generic.PhysicalViewer.Layer.grid": "Grid",
  "Generic.PhysicalViewer.Layer.labels": "Labels",
  "Generic.PhysicalViewer.Layer.objects": "Objects",
  "Generic.PhysicalViewer.Layer.openings": "Openings",
  "Generic.PhysicalViewer.Layer.rooms": "Rooms",
  "Generic.PhysicalViewer.Layer.walls": "Walls",
  "Generic.PhysicalViewer.Layer.zones": "Zones",
  "Generic.PhysicalViewer.Layers": "Layers",
  "Generic.PhysicalViewer.Links": "Links",
  "Generic.PhysicalViewer.NoLevel": "This floor plan couldn't be loaded.",
  "Generic.PhysicalViewer.OpenInAuditGraph": "Open in AuditGraph",
  "Generic.PhysicalViewer.Outline": "Outline",
  "Generic.PhysicalViewer.Raw": "Raw",
  "Generic.PhysicalViewer.SelectHint": "Select an object to see its details.",
  "Generic.PhysicalViewer.ShowDrawing": "Show drawing",
  "Generic.PhysicalViewer.SwitchFloor": "This object is on more than one floor \u2014 switch floor",
  "Generic.PhysicalViewer.Theme": "Theme",
  "Generic.PhysicalViewer.ThemeLegend.Alerts": "Open alerts \u00b7 worst on each",
  "Generic.PhysicalViewer.ThemeLegend.Badge": "Badge",
  "Generic.PhysicalViewer.ThemeLegend.BadgeOrKey": "Badge or key",
  "Generic.PhysicalViewer.ThemeLegend.Cameras": "Cameras",
  "Generic.PhysicalViewer.ThemeLegend.Code": "Code",
  "Generic.PhysicalViewer.ThemeLegend.Cool": "Cool",
  "Generic.PhysicalViewer.ThemeLegend.Devices": "Devices",
  "Generic.PhysicalViewer.ThemeLegend.Doors": "Doors \u00b7 strictest side",
  "Generic.PhysicalViewer.ThemeLegend.Free": "Free",
  "Generic.PhysicalViewer.ThemeLegend.HeightNote": "Top of each object above the floor",
  "Generic.PhysicalViewer.ThemeLegend.Hot": "Hot",
  "Generic.PhysicalViewer.ThemeLegend.Key": "Key",
  "Generic.PhysicalViewer.ThemeLegend.Locks": "Locks \u00b7 contacts \u00b7 REX",
  "Generic.PhysicalViewer.ThemeLegend.NoEntry": "No entry",
  "Generic.PhysicalViewer.ThemeLegend.Panels": "Panels \u00b7 sirens",
  "Generic.PhysicalViewer.ThemeLegend.Readers": "Readers \u00b7 intercoms",
  "Generic.PhysicalViewer.ThemeLegend.Sensors": "Sensors",
  "Generic.PhysicalViewer.ThemeLegend.ThermalNote": "Height + equipment load",
  "Generic.PhysicalViewer.Themes.blueprint": "Blueprint",
  "Generic.PhysicalViewer.Themes.height": "By height",
  "Generic.PhysicalViewer.Themes.hologram": "Hologram",
  "Generic.PhysicalViewer.Themes.kind": "By kind",
  "Generic.PhysicalViewer.Themes.mono": "Mono",
  "Generic.PhysicalViewer.Themes.nightvision": "Night vision",
  "Generic.PhysicalViewer.Themes.papermodel": "Paper model",
  "Generic.PhysicalViewer.Themes.rain": "Digital rain",
  "Generic.PhysicalViewer.Themes.room": "By room",
  "Generic.PhysicalViewer.Themes.secops": "Security ops",
  "Generic.PhysicalViewer.Themes.alerts": "Alerts",
  "Generic.PhysicalViewer.Themes.sketch": "Architect sketch",
  "Generic.PhysicalViewer.Themes.starship": "Starship",
  "Generic.PhysicalViewer.Themes.synthwave": "Synthwave",
  "Generic.PhysicalViewer.Themes.thermal": "Thermal",
  "Generic.PhysicalViewer.Themes.tron": "Light grid",
  "Generic.PhysicalViewer.Themes.zerobias": "ZeroBias",
  "Generic.PhysicalViewer.View2D": "2D",
  "Generic.PhysicalViewer.View3D": "3D",
  "Generic.Tags": "Tags",
};

/** `'Generic.PhysicalViewer.Layer.' + layer | pvText` → the English label. Pure: re-evaluates only when the key changes. */
@Pipe({ name: 'pvText' })
export class PhysicalTextPipe implements PipeTransform {
  transform(key: string | null | undefined, params?: Record<string, unknown>): string {
    if (!key) {
      return '';
    }
    const text = PHYSICAL_STRINGS[key] ?? key;
    return params ? text.replace(/\{\{(\w+)\}\}/g, (_, name) => String(params[name] ?? '')) : text;
  }
}
