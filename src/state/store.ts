export type AppStatus =
  | 'idle'
  | 'validating'
  | 'loading-source'
  | 'ready'
  | 'editing'
  | 'loading-engine'
  | 'processing'
  | 'optimizing'
  | 'success'
  | 'warning'
  | 'error'
  | 'cancelled';
const transitions: Record<AppStatus, AppStatus[]> = {
  idle: ['validating'],
  validating: ['loading-source', 'error', 'idle'],
  'loading-source': ['ready', 'error', 'idle'],
  ready: ['editing', 'processing', 'loading-engine', 'idle', 'error'],
  editing: ['processing', 'loading-engine', 'ready', 'idle', 'error'],
  'loading-engine': ['ready', 'processing', 'error', 'cancelled'],
  processing: ['optimizing', 'success', 'warning', 'error', 'cancelled'],
  optimizing: ['success', 'warning', 'error', 'cancelled'],
  success: ['editing', 'idle', 'processing'],
  warning: ['editing', 'idle', 'processing'],
  error: ['idle', 'validating', 'ready'],
  cancelled: ['ready', 'idle', 'processing'],
};
export class AppStore {
  status: AppStatus = 'idle';
  transition(next: AppStatus): void {
    if (!transitions[this.status].includes(next))
      throw new Error(`Invalid application transition: ${this.status} → ${next}`);
    this.status = next;
  }
  force(next: AppStatus): void {
    this.status = next;
  }
}
