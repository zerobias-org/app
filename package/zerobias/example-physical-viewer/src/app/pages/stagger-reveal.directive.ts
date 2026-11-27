import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Staggered slide-in for a horizontal scroller: when scrolling brings items into view, they slide + fade in one after
 * another, from the side the scroll is heading. Items in view at first render are left alone (the page has its own
 * entrance), and an item that scrolls back out resets, so it animates again next time.
 *
 * It only toggles classes / a custom property on the item's `revealTarget` child; the host's styles own the motion:
 *   `.is-revealing` (+ `.from-before` when scrolling back), `--reveal-delay` for the stagger.
 */
@Directive({ selector: '[appStaggerReveal]' })
export class StaggerReveal {
  /** Selector for the scroller's items (direct children). */
  readonly revealItems = input('.plan-tile-link');
  /** Selector, within an item, of the element that animates. */
  readonly revealTarget = input('.plan-tile');
  /** The beat between items revealed in one burst (e.g. one arrow click). */
  readonly revealStagger = input(90);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly visible = new WeakSet<Element>();
  private lastScrollLeft = 0;
  private primed = false;
  /** The current reveal burst (one paging scroll reports its cards across several callbacks). */
  private burst = { startedAt: 0, count: 0 };

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      // Fire a little before an item crosses the edge, so it's already in its start pose as it appears.
      const intersections = new IntersectionObserver((entries) => this.onIntersect(entries), {
        root: this.host, rootMargin: '0px 48px', threshold: 0,
      });
      const observeItems = () => this.host.querySelectorAll(this.revealItems()).forEach((item) => intersections.observe(item));
      observeItems();
      // Items come and go with the search: watch the new ones.
      const mutations = new MutationObserver(observeItems);
      mutations.observe(this.host, { childList: true });
      destroyRef.onDestroy(() => {
        intersections.disconnect();
        mutations.disconnect();
      });
    });
  }

  private onIntersect(entries: IntersectionObserverEntry[]): void {
    const scrollLeft = this.host.scrollLeft;
    const backwards = scrollLeft < this.lastScrollLeft;
    this.lastScrollLeft = scrollLeft;

    const entering: Element[] = [];
    for (const entry of entries) {
      if (entry.isIntersecting && !this.visible.has(entry.target)) {
        this.visible.add(entry.target);
        entering.push(entry.target);
      } else if (!entry.isIntersecting) {
        this.visible.delete(entry.target);
      }
    }
    // The first report is everything already on screen: no reveal for those.
    if (!this.primed) {
      this.primed = true;
      return;
    }
    // Stagger in the order they appear: left to right going forward, right to left going back.
    entering.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    if (backwards) {
      entering.reverse();
    }
    // Each card starts one beat after the previous one in the burst, however its callback happened to fall.
    const now = performance.now();
    if (now - this.burst.startedAt > 600) {
      this.burst = { startedAt: now, count: 0 };
    }
    for (const item of entering) {
      const delay = Math.max(0, this.burst.count++ * this.revealStagger() - (now - this.burst.startedAt));
      this.reveal(item, delay, backwards);
    }
  }

  private reveal(item: Element, delay: number, backwards: boolean): void {
    const target = item.querySelector<HTMLElement>(this.revealTarget());
    if (!target) {
      return;
    }
    target.classList.remove('is-revealing', 'from-before');
    void target.offsetWidth; // restart the animation if it was mid-reveal
    target.style.setProperty('--reveal-delay', `${Math.round(delay)}ms`);
    target.classList.add('is-revealing');
    target.classList.toggle('from-before', backwards);
    target.addEventListener('animationend', () => target.classList.remove('is-revealing', 'from-before'), { once: true });
  }
}
