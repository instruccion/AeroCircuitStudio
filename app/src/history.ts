export class SnapshotHistory<T> {
  private snapshots: T[] = []
  private cursor = -1

  reset(initial: T): void { this.snapshots = [initial]; this.cursor = 0 }
  push(snapshot: T): boolean {
    if (Object.is(this.snapshots[this.cursor], snapshot)) return false
    this.snapshots = this.snapshots.slice(0, this.cursor + 1)
    this.snapshots.push(snapshot)
    this.cursor = this.snapshots.length - 1
    return true
  }
  undo(): T | undefined { if (this.cursor <= 0) return undefined; this.cursor -= 1; return this.snapshots[this.cursor] }
  redo(): T | undefined { if (this.cursor >= this.snapshots.length - 1) return undefined; this.cursor += 1; return this.snapshots[this.cursor] }
  get canUndo(): boolean { return this.cursor > 0 }
  get canRedo(): boolean { return this.cursor >= 0 && this.cursor < this.snapshots.length - 1 }
}
