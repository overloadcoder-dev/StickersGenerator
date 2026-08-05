export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(
    private current: T,
    private readonly clone: (value: T) => T,
    private readonly limit = 60,
  ) {}
  get value(): T {
    return this.clone(this.current);
  }
  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  push(next: T): void {
    this.past.push(this.clone(this.current));
    if (this.past.length > this.limit) this.past.shift();
    this.current = this.clone(next);
    this.future = [];
  }
  replace(next: T): void {
    this.current = this.clone(next);
  }
  undo(): T {
    const previous = this.past.pop();
    if (!previous) return this.value;
    this.future.push(this.clone(this.current));
    this.current = previous;
    return this.value;
  }
  redo(): T {
    const next = this.future.pop();
    if (!next) return this.value;
    this.past.push(this.clone(this.current));
    this.current = next;
    return this.value;
  }
  reset(next: T): void {
    this.past = [];
    this.future = [];
    this.current = this.clone(next);
  }
}
