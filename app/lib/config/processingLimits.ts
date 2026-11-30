export const PROCESSING_LIMITS = {
  staticMaxBytes: 25 * 1024 * 1024,
  animatedDesktopMaxBytes: 40 * 1024 * 1024,
  animatedMobileMaxBytes: 20 * 1024 * 1024,
  maxImportedDimension: 4096,
  maxDecodedDurationSeconds: 10,
  maxOptimizationAttempts: 10,
  webpInitialQuality: 0.92,
  webpMinimumQuality: 0.45,
  webpEmergencyQuality: 0.3,
} as const;
