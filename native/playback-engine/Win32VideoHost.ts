import type { PlaybackViewportBounds } from './PlaybackEngine';

const WS_CHILD = 0x40000000;
const WS_CLIPSIBLINGS = 0x04000000;
const WS_DISABLED = 0x08000000;

const SW_HIDE = 0;
const HWND_TOP = 0n;
const SWP_NOACTIVATE = 0x0010;
const SWP_SHOWWINDOW = 0x0040;

interface User32Api {
  CreateWindowExW: (
    exStyle: number,
    className: string,
    windowName: string,
    style: number,
    x: number,
    y: number,
    width: number,
    height: number,
    parentHwnd: bigint,
    menu: bigint,
    instance: bigint,
    param: bigint,
  ) => bigint;
  SetWindowPos: (
    hwnd: bigint,
    insertAfter: bigint,
    x: number,
    y: number,
    cx: number,
    cy: number,
    flags: number,
  ) => boolean;
  ShowWindow: (hwnd: bigint, cmdShow: number) => boolean;
  DestroyWindow: (hwnd: bigint) => boolean;
}

function readHwndFromBuffer(handleBuffer: Buffer): bigint {
  if (handleBuffer.length >= 8) {
    return handleBuffer.readBigUInt64LE(0);
  }
  return BigInt(handleBuffer.readUInt32LE(0));
}

function loadUser32(): User32Api {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const koffi = require('koffi') as typeof import('koffi');
  const user32 = koffi.load('user32.dll');

  return {
    CreateWindowExW: user32.func('__stdcall', 'CreateWindowExW', 'uintptr_t', [
      'uint32_t',
      'str16',
      'str16',
      'uint32_t',
      'int32_t',
      'int32_t',
      'int32_t',
      'int32_t',
      'uintptr_t',
      'uintptr_t',
      'uintptr_t',
      'uintptr_t',
    ]) as User32Api['CreateWindowExW'],
    SetWindowPos: user32.func('__stdcall', 'SetWindowPos', 'bool', [
      'uintptr_t',
      'uintptr_t',
      'int32_t',
      'int32_t',
      'int32_t',
      'int32_t',
      'uint32_t',
    ]) as User32Api['SetWindowPos'],
    ShowWindow: user32.func('__stdcall', 'ShowWindow', 'bool', [
      'uintptr_t',
      'int32_t',
    ]) as User32Api['ShowWindow'],
    DestroyWindow: user32.func('__stdcall', 'DestroyWindow', 'bool', [
      'uintptr_t',
    ]) as User32Api['DestroyWindow'],
  };
}

/**
 * Hosts a native Win32 WS_CHILD window parented to Electron's BrowserWindow HWND.
 * WS_DISABLED forwards mouse/keyboard input to the parent BrowserWindow while mpv
 * renders GPU-accelerated video frames directly into this child surface.
 */
export class Win32VideoHost {
  private user32: User32Api | null = null;
  private childHwnd: bigint | null = null;

  public create(parentWindowHandle: Buffer): string {
    if (process.platform !== 'win32') {
      throw new Error('Win32VideoHost is only supported on Windows');
    }

    if (this.childHwnd !== null) {
      return this.childHwnd.toString(10);
    }

    const parentHwnd = readHwndFromBuffer(parentWindowHandle);
    const user32 = loadUser32();
    const childHwnd = BigInt(
      user32.CreateWindowExW(
        0,
        'STATIC',
        'RewindVideoSurface',
        WS_CHILD | WS_CLIPSIBLINGS | WS_DISABLED,
        0,
        0,
        1,
        1,
        parentHwnd,
        0n,
        0n,
        0n,
      ),
    );

    if (childHwnd === 0n) {
      throw new Error('Failed to create Win32 WS_CHILD video host window');
    }

    this.user32 = user32;
    this.childHwnd = childHwnd;
    return childHwnd.toString(10);
  }

  public setBounds(bounds: PlaybackViewportBounds | null): void {
    if (!this.user32 || this.childHwnd === null) return;

    if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
      this.user32.ShowWindow(this.childHwnd, SW_HIDE);
      return;
    }

    this.user32.SetWindowPos(
      this.childHwnd,
      HWND_TOP,
      Math.round(bounds.x),
      Math.round(bounds.y),
      Math.round(bounds.width),
      Math.round(bounds.height),
      SWP_NOACTIVATE | SWP_SHOWWINDOW,
    );
  }

  public destroy(): void {
    if (this.user32 && this.childHwnd !== null) {
      this.user32.DestroyWindow(this.childHwnd);
    }
    this.childHwnd = null;
    this.user32 = null;
  }
}
