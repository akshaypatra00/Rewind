import { app, BrowserWindow, protocol } from 'electron';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { IPC_CHANNELS } from '@shared/constants/channels';
import { openDatabase, type RewindDatabase } from '../database/connection';
import { runMigrations } from '../database/migrations';
import { createMainWindow } from './windows/mainWindow';
import { registerIpcHandlers } from './ipc/registerIpc';
import { PlaybackService } from './services/playbackService';
import { PlaybackMemoryService } from './services/playbackMemoryService';
import { LibraryService } from './services/libraryService';
import { validateMediaFilePaths } from './services/mediaFileValidator';
import type { SelectedMediaFile } from '@shared/types/media';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'rewind-thumb',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
      corsEnabled: true,
    },
  },
]);

export class RewindApp {
  private mainWindow: BrowserWindow | null = null;
  private cleanupIpc: (() => void) | null = null;
  private db: RewindDatabase | null = null;
  private libraryService: LibraryService | null = null;
  private pendingOpenFile: SelectedMediaFile | null = null;
  private readonly playbackService = new PlaybackService();

  private extractMediaFromArgv(argv: string[]): SelectedMediaFile | null {
    const candidates = argv.filter((arg) => !arg.startsWith('-') && arg.length > 2);
    const validated = validateMediaFilePaths(candidates);
    return validated[0] ?? null;
  }

  public start(): void {
    const hasSingleInstanceLock = app.requestSingleInstanceLock();
    if (!hasSingleInstanceLock) {
      app.quit();
      return;
    }

    this.pendingOpenFile = this.extractMediaFromArgv(process.argv.slice(1));

    app.setName('Rewind');
    app.setAppUserModelId('com.rewind.mediaplayer');

    app.on('second-instance', (_event, commandLine) => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        if (this.mainWindow.isMinimized()) {
          this.mainWindow.restore();
        }
        this.mainWindow.focus();
        const media = this.extractMediaFromArgv(commandLine.slice(1));
        if (media) {
          this.mainWindow.webContents.send(IPC_CHANNELS.APP_OPEN_FILE, media);
        }
      }
    });

    app.whenReady().then(() => {
      this.initializeDatabase();
      this.registerThumbnailProtocol();
      this.openMainWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          this.openMainWindow();
        }
      });
    });

    app.on('before-quit', () => {
      this.playbackService.flushProgress(false);
      void this.playbackService.dispose();
      this.closeDatabase();
    });

    app.on('window-all-closed', () => {
      this.cleanupIpc?.();
      this.cleanupIpc = null;
      this.playbackService.flushProgress(false);
      void this.playbackService.dispose();
      this.closeDatabase();
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });
  }

  private initializeDatabase(): void {
    const userDataPath = app.getPath('userData');
    const dbPath = path.join(userDataPath, 'rewind.db');
    this.db = openDatabase(dbPath);
    runMigrations(this.db);

    const memoryService = new PlaybackMemoryService(this.db);
    this.libraryService = new LibraryService(this.db, userDataPath, () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send(IPC_CHANNELS.LIBRARY_UPDATED, null);
      }
    });
    this.playbackService.attachPersistence(memoryService, this.libraryService);
  }

  private registerThumbnailProtocol(): void {
    const thumbRoot = path.resolve(app.getPath('userData'), 'thumbnails');
    protocol.handle('rewind-thumb', async (request) => {
      try {
        const url = new URL(request.url);
        const fileName = path.basename(decodeURIComponent(url.pathname));
        const targetPath = path.resolve(thumbRoot, fileName);
        if (!targetPath.startsWith(thumbRoot + path.sep)) {
          return new Response('Forbidden', { status: 403 });
        }
        const data = await fsp.readFile(targetPath);
        return new Response(data, {
          status: 200,
          headers: {
            'content-type': 'image/jpeg',
            'cache-control': 'public, max-age=3600',
          },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });
  }

  private openMainWindow(): void {
    if (!this.libraryService) {
      throw new Error('LibraryService not initialized');
    }
    this.mainWindow = createMainWindow();
    this.playbackService.attachWindow(this.mainWindow);
    this.cleanupIpc = registerIpcHandlers(
      this.mainWindow,
      this.playbackService,
      this.libraryService,
      () => {
        const file = this.pendingOpenFile;
        this.pendingOpenFile = null;
        return file;
      },
    );
    this.mainWindow.on('closed', () => {
      this.cleanupIpc?.();
      this.cleanupIpc = null;
      this.mainWindow = null;
      this.playbackService.flushProgress(false);
      void this.playbackService.dispose();
    });
  }

  private closeDatabase(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // Ignore double close.
      }
      this.db = null;
    }
  }
}
