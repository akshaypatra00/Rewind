import net from 'node:net';

interface PendingRequest {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
}

export interface MpvEventMessage {
  event: string;
  id?: number;
  name?: string;
  data?: unknown;
  reason?: string;
  file_error?: string;
}

interface MpvCommandResponse {
  request_id?: number;
  error?: string;
  data?: unknown;
}

export class MpvIpcClient {
  private socket: net.Socket | null = null;
  private buffer = '';
  private nextRequestId = 1;
  private pending = new Map<number, PendingRequest>();
  private eventListeners = new Set<(message: MpvEventMessage) => void>();
  private closeListeners = new Set<() => void>();

  public async connect(pipePath: string, timeoutMs = 4000): Promise<void> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      try {
        await this.tryConnectOnce(pipePath);
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
    }

    throw new Error(`Timed out connecting to mpv IPC pipe: ${pipePath}`);
  }

  private tryConnectOnce(pipePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(pipePath);

      const onError = (err: Error) => {
        socket.destroy();
        reject(err);
      };

      socket.once('error', onError);
      socket.once('connect', () => {
        socket.removeListener('error', onError);
        this.attachSocket(socket);
        resolve();
      });
    });
  }

  private attachSocket(socket: net.Socket): void {
    this.socket = socket;
    socket.setEncoding('utf8');

    socket.on('data', (chunk: string) => {
      this.buffer += chunk;
      let newlineIndex = this.buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = this.buffer.slice(0, newlineIndex).trim();
        this.buffer = this.buffer.slice(newlineIndex + 1);
        if (line.length > 0) {
          this.handleLine(line);
        }
        newlineIndex = this.buffer.indexOf('\n');
      }
    });

    socket.on('close', () => {
      this.rejectAllPending(new Error('mpv IPC socket closed'));
      this.socket = null;
      for (const listener of this.closeListeners) {
        listener();
      }
    });

    socket.on('error', () => {
      // Handled by close listener.
    });
  }

  private handleLine(line: string): void {
    let parsed: MpvCommandResponse & MpvEventMessage;
    try {
      parsed = JSON.parse(line) as MpvCommandResponse & MpvEventMessage;
    } catch {
      return;
    }

    if (typeof parsed.request_id === 'number') {
      const entry = this.pending.get(parsed.request_id);
      if (entry) {
        this.pending.delete(parsed.request_id);
        if (parsed.error && parsed.error !== 'success') {
          entry.reject(new Error(`mpv command error: ${parsed.error}`));
        } else {
          entry.resolve(parsed.data);
        }
      }
      return;
    }

    if (typeof parsed.event === 'string') {
      for (const listener of this.eventListeners) {
        listener(parsed);
      }
    }
  }

  public command<T = unknown>(args: Array<string | number | boolean>): Promise<T> {
    if (!this.socket || this.socket.destroyed) {
      return Promise.reject(new Error('mpv IPC socket is not connected'));
    }

    const requestId = this.nextRequestId++;
    const payload = JSON.stringify({
      command: args,
      request_id: requestId,
    });

    return new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: resolve as (data: unknown) => void,
        reject,
      });

      this.socket!.write(`${payload}\n`, (err) => {
        if (err) {
          this.pending.delete(requestId);
          reject(err);
        }
      });
    });
  }

  public onEvent(listener: (message: MpvEventMessage) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  public onClose(listener: () => void): () => void {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  public dispose(): void {
    this.rejectAllPending(new Error('mpv IPC client disposed'));
    if (this.socket && !this.socket.destroyed) {
      this.socket.destroy();
    }
    this.socket = null;
    this.eventListeners.clear();
    this.closeListeners.clear();
  }

  private rejectAllPending(err: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(err);
    }
    this.pending.clear();
  }
}
