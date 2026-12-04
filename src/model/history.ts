/** スナップショット方式の undo/redo 履歴 */
export class History<T> {
  private stack: T[];
  private index = 0;

  constructor(
    initial: T,
    private readonly limit = 100,
    private readonly clone: (v: T) => T = structuredClone,
  ) {
    this.stack = [this.clone(initial)];
  }

  get current(): T {
    return this.clone(this.stack[this.index]);
  }
  get canUndo(): boolean {
    return this.index > 0;
  }
  get canRedo(): boolean {
    return this.index < this.stack.length - 1;
  }

  push(v: T): void {
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(this.clone(v));
    if (this.stack.length > this.limit) this.stack.splice(0, this.stack.length - this.limit);
    this.index = this.stack.length - 1;
  }

  /** 履歴を作り直す（新規作成・読み込み時） */
  reset(v: T): void {
    this.stack = [this.clone(v)];
    this.index = 0;
  }

  undo(): T {
    if (this.canUndo) this.index--;
    return this.current;
  }
  redo(): T {
    if (this.canRedo) this.index++;
    return this.current;
  }
}
