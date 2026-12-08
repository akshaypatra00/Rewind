import { z } from 'zod';

export const validatePathsRequestSchema = z.object({
  paths: z.array(z.string().min(1).max(4096)).min(1).max(500),
});

export const openMediaDialogRequestSchema = z
  .object({
    allowMultiple: z.boolean().optional(),
  })
  .optional();

export const loadFileRequestSchema = z.object({
  filePath: z.string().min(1).max(4096),
  startPositionSeconds: z.number().min(0).finite().optional(),
});

export const seekRequestSchema = z.object({
  positionSeconds: z.number().min(0).finite(),
});

export const setVolumeRequestSchema = z.object({
  volume: z.number().min(0).max(150).finite(),
});

export const setMutedRequestSchema = z.object({
  muted: z.boolean(),
});

export const setSpeedRequestSchema = z.object({
  speed: z.number().min(0.25).max(4).finite(),
});

export const setAudioTrackRequestSchema = z.object({
  trackId: z.number().int().positive(),
});

export const setSubtitleTrackRequestSchema = z.object({
  trackId: z.number().int().positive().nullable(),
});

export const addExternalSubtitleRequestSchema = z.object({
  subtitlePath: z.string().min(1).max(4096),
});

export const setViewportRequestSchema = z.object({
  bounds: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      width: z.number().min(0).finite(),
      height: z.number().min(0).finite(),
    })
    .nullable(),
});

export const setFullscreenRequestSchema = z.object({
  fullscreen: z.boolean(),
});

export const setAlwaysOnTopRequestSchema = z.object({
  alwaysOnTop: z.boolean(),
});

export const setAspectRatioRequestSchema = z.object({
  ratio: z.enum(['auto', '16:9', '4:3', '21:9', '1:1']),
});

export const setRotationRequestSchema = z.object({
  degrees: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
});

export const setZoomRequestSchema = z.object({
  zoom: z.number().min(-1).max(2).finite(),
});

export const setEqualizerRequestSchema = z.object({
  brightness: z.number().min(-100).max(100).optional(),
  contrast: z.number().min(-100).max(100).optional(),
  saturation: z.number().min(-100).max(100).optional(),
  gamma: z.number().min(-100).max(100).optional(),
});

export const setDelayRequestSchema = z.object({
  seconds: z.number().min(-10).max(10).finite(),
});

export const setLoopFileRequestSchema = z.object({
  loop: z.boolean(),
});

export const frameStepRequestSchema = z.object({
  direction: z.enum(['forward', 'backward']),
});

export const listVideosQuerySchema = z
  .object({
    mediaKind: z.enum(['video', 'audio']).optional(),
    search: z.string().max(256).optional(),
    filter: z.enum(['all', 'in_progress', 'completed', 'unwatched']).optional(),
    sortBy: z.enum(['title', 'created_at', 'duration', 'last_watched']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
  })
  .optional();

export const importFilesRequestSchema = z.object({
  paths: z.array(z.string().min(1).max(4096)).min(1).max(2000),
});

export const importFolderRequestSchema = z.object({
  folderPath: z.string().min(1).max(4096),
});

export const videoIdRequestSchema = z.object({
  videoId: z.number().int().positive(),
});

export const idRequestSchema = z.object({
  id: z.number().int().positive(),
});

export const createPlaylistRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export const renamePlaylistRequestSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(120),
});

export const playlistItemRequestSchema = z.object({
  playlistId: z.number().int().positive(),
  videoId: z.number().int().positive(),
});

export const reorderPlaylistRequestSchema = z.object({
  playlistId: z.number().int().positive(),
  orderedVideoIds: z.array(z.number().int().positive()),
});

export const updateSettingsRequestSchema = z.object({
  defaultSpeed: z.number().min(0.25).max(4).finite().optional(),
  defaultVolume: z.number().min(0).max(150).finite().optional(),
  resumeBehavior: z.enum(['auto', 'ask', 'restart']).optional(),
  completionThreshold: z.number().min(0.5).max(0.99).finite().optional(),
  autoPlayNext: z.boolean().optional(),
  subtitleFontSize: z.number().int().min(16).max(96).optional(),
  subtitleDefaultLanguage: z.string().max(16).optional(),
  accentColor: z.enum(['indigo', 'sky', 'emerald', 'rose']).optional(),
  libraryViewMode: z.enum(['grid', 'list']).optional(),
});

export type ValidatePathsRequest = z.infer<typeof validatePathsRequestSchema>;
export type OpenMediaDialogRequest = z.infer<typeof openMediaDialogRequestSchema>;
export type LoadFileRequest = z.infer<typeof loadFileRequestSchema>;
export type SeekRequest = z.infer<typeof seekRequestSchema>;
export type SetVolumeRequest = z.infer<typeof setVolumeRequestSchema>;
export type SetMutedRequest = z.infer<typeof setMutedRequestSchema>;
export type SetSpeedRequest = z.infer<typeof setSpeedRequestSchema>;
export type SetAudioTrackRequest = z.infer<typeof setAudioTrackRequestSchema>;
export type SetSubtitleTrackRequest = z.infer<typeof setSubtitleTrackRequestSchema>;
export type AddExternalSubtitleRequest = z.infer<typeof addExternalSubtitleRequestSchema>;
export type SetViewportRequest = z.infer<typeof setViewportRequestSchema>;
export type SetFullscreenRequest = z.infer<typeof setFullscreenRequestSchema>;
export type ListVideosQueryRequest = z.infer<typeof listVideosQuerySchema>;
