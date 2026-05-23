const DEFAULT_ITEM_SIZE = 72;
const DEFAULT_SCROLL_TIMEOUT_MS = 100;
const DEFAULT_VIRTUAL_ITEM_COUNT = 129;
const RECENTER_EDGE_ITEMS = 16;

export type ScrollSnapInputOptions = {
  host: HTMLElement;
  itemSize?: number;
  scrollTimeoutMs?: number;
  virtualItemCount?: number;
};

export type ScrollSnapInputEvent = {
  direction: -1 | 1;
  slide: number;
};

export class ScrollSnapInput {
  public readonly element = document.createElement('div');

  private readonly itemSize: number;
  private readonly middleSlide: number;
  private readonly scrollTimeoutMs: number;
  private pendingSteps = 0;
  private slide = 0;
  private slideScrollTop = 0;
  private scrollTimeoutId: number | null = null;
  private suppressScroll = true;
  private rafId = 0;

  constructor({
    host,
    itemSize = DEFAULT_ITEM_SIZE,
    scrollTimeoutMs = DEFAULT_SCROLL_TIMEOUT_MS,
    virtualItemCount = DEFAULT_VIRTUAL_ITEM_COUNT,
  }: ScrollSnapInputOptions) {
    const itemCount = Math.max(3, Math.trunc(virtualItemCount));

    this.itemSize = Math.max(1, itemSize);
    this.middleSlide = Math.floor(itemCount / 2);
    this.scrollTimeoutMs = scrollTimeoutMs;

    this.element.className = 'scroll-snap-input';
    this.element.setAttribute('aria-hidden', 'true');
    this.element.style.setProperty('--scroll-snap-input-item-size', `${this.itemSize}px`);

    const track = document.createElement('div');
    track.className = 'scroll-snap-input__track';

    for (let index = 0; index < itemCount; index += 1) {
      const item = document.createElement('div');
      item.className = 'scroll-snap-input__item';
      item.dataset.index = String(index);
      track.appendChild(item);
    }

    this.element.appendChild(track);
    host.appendChild(this.element);

    this.element.addEventListener('scroll', this.handleScroll, { passive: true });
    this.reset();
  }

  consumeSteps() {
    const steps = this.pendingSteps;
    this.pendingSteps = 0;

    return steps;
  }

  reset() {
    this.setScrollTop(this.middleSlide * this.itemSize);
  }

  dispose() {
    this.element.removeEventListener('scroll', this.handleScroll);
    window.clearTimeout(this.scrollTimeoutId ?? undefined);
    cancelAnimationFrame(this.rafId);
    this.element.remove();
  }

  private setScrollTop(scrollTop: number) {
    this.suppressScroll = true;
    this.element.style.scrollBehavior = 'auto';
    this.element.scrollTop = scrollTop;
    this.update();

    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.suppressScroll = false;
      this.element.style.scrollBehavior = '';
    });
  }

  private update() {
    this.slide = this.getSlide();
    this.slideScrollTop = this.slide * this.itemSize;
  }

  private getSlide() {
    return Math.round(this.element.scrollTop / this.itemSize);
  }

  private handleScroll = () => {
    requestAnimationFrame(() => {
      if (this.suppressScroll) {
        this.update();
        return;
      }

      const newSlide = this.getSlide();

      if (newSlide !== this.slide) {
        this.addSteps(newSlide - this.slide);
        this.update();
      }

      window.clearTimeout(this.scrollTimeoutId ?? undefined);
      this.scrollTimeoutId = window.setTimeout(this.handleScrollEnd, this.scrollTimeoutMs);
    });
  };

  private addSteps(stepDelta: number) {
    const wholeSteps = Math.trunc(stepDelta);

    if (wholeSteps === 0) {
      return;
    }

    this.pendingSteps += wholeSteps;
    this.dispatch('snap-pass', {
      direction: wholeSteps > 0 ? 1 : -1,
      slide: this.slide + wholeSteps,
    });
  }

  private handleScrollEnd = () => {
    this.scrollTimeoutId = null;
    this.update();
    this.dispatch('snap-stop', { direction: this.element.scrollTop > this.slideScrollTop ? 1 : -1, slide: this.slide });

    if (this.slide < RECENTER_EDGE_ITEMS || this.slide > this.element.children[0].children.length - RECENTER_EDGE_ITEMS) {
      this.reset();
    }
  };

  private dispatch(event: string, detail: ScrollSnapInputEvent) {
    this.element.dispatchEvent(new CustomEvent(event, { detail }));
  }
}
