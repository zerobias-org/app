import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, signal, viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { ZbEmptyStateContainerComponent } from '@zerobias-org/ngx-library';

import { PhysicalDataService, type PhysicalPlanTile } from '../physical/physical-data.service';
import { MOCK_FLOOR_PLAN_BOUNDARY, mockFloorPlanBoundary } from './floor-plan-tiles.mock';
import { StaggerReveal } from './stagger-reveal.directive';

/**
 * A tile: the plan plus a stable key and its size, ready to show. The key is the AuditGraph object id: a source id is
 * only unique within its boundary, and not even there when several pipelines collected the same plan.
 */
type Tile = PhysicalPlanTile & { key: string; size: string | null };

/** A boundary and all its plans, as loaded. */
interface BoundaryTiles {
  boundaryId: string;
  boundaryName: string;
  tiles: Tile[];
}

/** One boundary's row: its plans that match the search. */
interface BoundaryRow extends BoundaryTiles {
  /** All of the boundary's plans, for "3 of 5" while searching. */
  total: number;
}

/** Which ends of a row's carousel have more to scroll to (drives the arrows and the edge fades). */
type RowEdges = { before: boolean; after: boolean };

const UNIT_ABBREVIATIONS: Record<string, string> = { FOOT: 'ft', FEET: 'ft', METER: 'm', METRE: 'm', INCH: 'in', CENTIMETER: 'cm', MILLIMETER: 'mm' };

/** `160.7 × 160.7 ft`, or null when the plan has no extent. */
function sizeOf(extent: PhysicalPlanTile['extent']): string | null {
  if (!extent?.width || !extent?.depth) {
    return null;
  }
  const unit = extent.unit ? UNIT_ABBREVIATIONS[extent.unit.toUpperCase()] ?? extent.unit.toLowerCase() : '';
  return `${extent.width} × ${extent.depth} ${unit}`.trim();
}

/**
 * Floor plans — a row per boundary (all of them; while searching, only those with a match), each a carousel of its
 * floor plans as cards with the drawing as the card image.
 * The plans come in one pass (each boundary's FloorPlan query, in parallel); each drawing then loads on its own, so
 * the rows show at once and the images fade in as they arrive. A card opens the plan in the viewer.
 */
@Component({
  selector: 'app-floor-plan-tiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, MatCardModule, MatFormFieldModule, MatInputModule, MatIconModule, MatButtonModule,
    ZbEmptyStateContainerComponent, StaggerReveal,
  ],
  templateUrl: './floor-plan-tiles.html',
  styleUrl: './floor-plan-tiles.scss',
})
export class FloorPlanTiles {
  private readonly physical = inject(PhysicalDataService);

  protected readonly skeletonRows = [1, 2];
  protected readonly skeletonTiles = [1, 2, 3, 4, 5];
  protected readonly loading = signal(true);
  /** Every boundary with its plans, in name order. */
  protected readonly boundaries = signal<BoundaryTiles[]>([]);
  protected readonly planCount = computed(() => this.boundaries().reduce((count, b) => count + b.tiles.length, 0));
  protected readonly search = signal('');
  /** Drawing URL per tile key: undefined while resolving, null when the plan has none (or it failed to load). */
  protected readonly drawings = signal<Record<string, string | null | undefined>>({});
  /** Tiles whose image has finished loading (it fades in). */
  protected readonly loaded = signal<Record<string, boolean>>({});
  /** Per boundary: whether its carousel can scroll back / on. Unknown until measured — then both arrows show. */
  protected readonly edges = signal<Record<string, RowEdges>>({});

  /**
   * The rows: every boundary (plans or not) when there's no search; while searching, only the boundaries with a
   * matching plan, each narrowed to its matches.
   */
  protected readonly rows = computed<BoundaryRow[]>(() => {
    const terms = this.search().trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = this.boundaries().map((boundary) => ({
      ...boundary,
      total: boundary.tiles.length,
      tiles: terms.length
        ? boundary.tiles.filter((tile) => {
          const text = [tile.name, tile.id, tile.boundaryName, tile.level, tile.revision].join(' ').toLowerCase();
          return terms.every((term) => text.includes(term));
        })
        : boundary.tiles,
    }));
    return terms.length ? rows.filter((row) => row.tiles.length) : rows;
  });
  protected readonly shownCount = computed(() => this.rows().reduce((count, row) => count + row.tiles.length, 0));
  /** The rendered carousels (re-queried as rows come and go with the search). */
  private readonly tracks = viewChildren<ElementRef<HTMLElement>>('track');

  constructor() {
    void this.load();
    // Measure every carousel once it's laid out (and again when the search changes the rows), and on resize.
    afterRenderEffect({ read: () => this.measureAll(this.tracks()) });
    const onResize = () => this.measureAll(this.tracks());
    window.addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', onResize));
  }

  /** Page a row's carousel by most of its visible width (whole cards snap into place). */
  protected page(track: HTMLElement, direction: 1 | -1): void {
    track.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: 'smooth' });
  }

  /** Re-measure which ends of a row can still scroll (on scroll, and when the row is first hovered). */
  protected measure(boundaryId: string, track: HTMLElement): void {
    const more = {
      before: track.scrollLeft > 4,
      after: track.scrollLeft + track.clientWidth < track.scrollWidth - 4,
    };
    const current = this.edges()[boundaryId];
    if (current?.before !== more.before || current?.after !== more.after) {
      this.edges.update((edges) => ({ ...edges, [boundaryId]: more }));
    }
  }

  private measureAll(tracks: readonly ElementRef<HTMLElement>[]): void {
    for (const track of tracks) {
      const boundaryId = track.nativeElement.dataset['boundaryId'];
      if (boundaryId) {
        this.measure(boundaryId, track.nativeElement);
      }
    }
  }

  protected markLoaded(key: string): void {
    this.loaded.update((loaded) => ({ ...loaded, [key]: true }));
  }

  protected markMissing(key: string): void {
    this.drawings.update((drawings) => ({ ...drawings, [key]: null }));
  }

  private async load(): Promise<void> {
    try {
      const loaded = await this.physical.listBoundaryFloorPlans();
      // TEMP — a fake boundary to overflow a carousel row (floor-plan-tiles.mock.ts).
      const mock = MOCK_FLOOR_PLAN_BOUNDARY ? mockFloorPlanBoundary() : null;
      const boundaries = (mock ? [...loaded, mock] : loaded)
        .map((boundary) => ({
          boundaryId: boundary.boundaryId,
          boundaryName: boundary.boundaryName,
          tiles: boundary.plans.map((plan) => ({ ...plan, key: `${plan.boundaryId}|${plan.objectId ?? plan.id}`, size: sizeOf(plan.extent) })),
        }))
        .sort((a, b) => a.boundaryName.localeCompare(b.boundaryName));
      this.boundaries.set(boundaries);
      const tiles = boundaries.flatMap((boundary) => boundary.tiles);
      // TEMP — the mock cards borrow the first real plan's drawing.
      const borrowed = tiles.find((tile) => tile.versionId);
      for (const tile of tiles) {
        const url = mock && tile.boundaryId === mock.boundaryId && borrowed
          ? this.physical.drawingUrl(borrowed.boundaryId, borrowed)
          : this.physical.drawingUrl(tile.boundaryId, tile);
        void url.then((src) => this.drawings.update((drawings) => ({ ...drawings, [tile.key]: src })));
      }
    } catch (error) {
      console.warn('[physical] failed to list floor plans', error);
    } finally {
      this.loading.set(false);
    }
  }
}
